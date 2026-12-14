import { lookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';

export function isPrivateIp(ip: string): boolean {
  let clean = ip.toLowerCase().trim().replace(/^\[|\]$/g, '');
  const zoneIdx = clean.indexOf('%');
  if (zoneIdx !== -1) clean = clean.slice(0, zoneIdx);

  if (clean.startsWith('::ffff:')) {
    const mapped = clean.slice(7);
    if (mapped.includes('.')) {
      clean = mapped;
    } else {
      const hexParts = mapped.split(':');
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          clean = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        }
      }
    }
  }

  if (clean.includes(':')) {
    if (
      clean === '::' ||
      clean === '::1' ||
      clean.startsWith('fe80:') ||
      clean.startsWith('fc') ||
      clean.startsWith('fd')
    ) {
      return true;
    }
    return false;
  }

  const ipv4 = clean.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4) return true;
  const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

export function isAllowedHostString(parsed: URL): boolean {
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    return false;
  }
  if (/^[\d.]+$/.test(host) || host.includes(':')) {
    return !isPrivateIp(host);
  }
  return true;
}

export async function isSafePublicUrl(
  parsed: URL,
  resolver: (hostname: string) => Promise<{ address: string }[]> = h => lookup(h, { all: true })
): Promise<boolean> {
  if (!isAllowedHostString(parsed)) return false;
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (/^[\d.]+$/.test(host) || host.includes(':')) return true;

  try {
    const addrs = await resolver(host);
    if (!addrs || addrs.length === 0) return false;
    return !addrs.some(a => isPrivateIp(a.address));
  } catch {
    return false;
  }
}

export function createPerAuditHostChecker() {
  const cache = new Map<string, Promise<boolean>>();
  return (parsed: URL): Promise<boolean> => {
    const key = `${parsed.protocol}//${parsed.hostname.toLowerCase()}`;
    let pending = cache.get(key);
    if (!pending) {
      pending = isSafePublicUrl(parsed);
      cache.set(key, pending);
    }
    return pending;
  };
}

/**
 * Connect-time DNS lookup for node:http/https that validates all resolved A/AAAA records
 * right before opening the TCP socket, eliminating DNS rebinding TOCTOU.
 */
function safeSocketLookup(
  hostname: string,
  _opts: unknown,
  cb: (err: NodeJS.ErrnoException | null, address: string, family: number) => void
) {
  lookup(hostname, { all: true })
    .then(addrs => {
      if (!addrs || addrs.length === 0 || addrs.some(a => isPrivateIp(a.address))) {
        cb(new Error('Blocked private or unresolvable IP') as NodeJS.ErrnoException, '', 4);
        return;
      }
      cb(null, addrs[0].address, addrs[0].family);
    })
    .catch(err => cb(err as NodeJS.ErrnoException, '', 4));
}

function nodeSafeGet(urlStr: string, headers: Record<string, string>, signal?: AbortSignal | null): Promise<Response> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const mod = parsed.protocol === 'https:' ? https : http;
    const req = mod.request(
      parsed,
      {
        method: 'GET',
        headers,
        lookup: safeSocketLookup as unknown as typeof import('node:dns').lookup,
      },
      res => {
        const chunks: Buffer[] = [];
        res.on('data', chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        res.on('end', () => {
          const body = Buffer.concat(chunks);
          const resHeaders = new Headers();
          for (const [k, v] of Object.entries(res.headers)) {
            if (Array.isArray(v)) v.forEach(item => resHeaders.append(k, item));
            else if (typeof v === 'string') resHeaders.set(k, v);
          }
          resolve(new Response(body, { status: res.statusCode ?? 200, headers: resHeaders }));
        });
      }
    );

    if (signal) {
      if (signal.aborted) {
        req.destroy(new Error('Aborted'));
        return;
      }
      const onAbort = () => req.destroy(new Error('Aborted'));
      signal.addEventListener('abort', onAbort, { once: true });
      req.on('close', () => signal.removeEventListener('abort', onAbort));
    }

    req.on('error', reject);
    req.end();
  });
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export async function safeFetch(
  initialUrl: string,
  init: RequestInit = {},
  maxRedirects = 5,
  fetchImpl?: FetchLike
): Promise<Response> {
  let currentUrl = initialUrl;
  const headerObj: Record<string, string> = {};
  if (init.headers && !(init.headers instanceof Headers) && !Array.isArray(init.headers)) {
    Object.assign(headerObj, init.headers);
  }

  for (let i = 0; i <= maxRedirects; i++) {
    let parsed: URL;
    try {
      parsed = new URL(currentUrl);
    } catch {
      throw new Error('Invalid URL');
    }
    if (!(await isSafePublicUrl(parsed))) {
      throw new Error('Blocked unsafe or private URL');
    }

    const res = fetchImpl
      ? await fetchImpl(currentUrl, { ...init, redirect: 'manual' })
      : await nodeSafeGet(currentUrl, headerObj, init.signal);

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) return res;
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }
    return res;
  }
  throw new Error('Too many redirects');
}
