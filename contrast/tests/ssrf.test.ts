import assert from 'node:assert/strict';
import { isPrivateIp, isSafePublicUrl, safeFetch } from '../lib/ssrf';

async function run() {
  // 1. Direct private IPs
  for (const ip of ['127.0.0.1', '10.0.0.5', '172.16.0.1', '192.168.1.1', '169.254.169.254', '::1', 'fe80::1', 'fd00::1']) {
    assert.equal(isPrivateIp(ip), true, `Expected ${ip} to be private`);
  }

  // 2. IPv4-mapped IPv6
  assert.equal(isPrivateIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateIp('::ffff:7f00:1'), true);
  assert.equal(isPrivateIp('::ffff:169.254.169.254'), true);
  assert.equal(isPrivateIp('93.184.216.34'), false);

  // 3. URL encoding tricks
  const blockedUrls = [
    'http://localhost:3000',
    'http://2130706433/',
    'http://0x7f.0.0.1/',
    'http://[::ffff:127.0.0.1]/',
    'http://[::1]/',
    'file:///etc/passwd',
  ];
  for (const raw of blockedUrls) {
    const ok = await isSafePublicUrl(new URL(raw));
    assert.equal(ok, false, `Expected ${raw} to be blocked`);
  }

  // 4. DNS rebinding / mixed public + private IP rejection
  const rebindOk = await isSafePublicUrl(
    new URL('https://evil.example.com'),
    async () => [{ address: '93.184.216.34' }, { address: '169.254.169.254' }]
  );
  assert.equal(rebindOk, false);

  // 5. Fail-closed on DNS error
  const dnsErrorOk = await isSafePublicUrl(
    new URL('https://nxdomain.example.com'),
    async () => {
      throw new Error('ENOTFOUND');
    }
  );
  assert.equal(dnsErrorOk, false);

  // 6. Public hostname resolving to public IP
  const publicOk = await isSafePublicUrl(
    new URL('https://example.com'),
    async () => [{ address: '93.184.216.34' }]
  );
  assert.equal(publicOk, true);

  // 7. Redirect chain ending at a private IP -> safeFetch throws
  await assert.rejects(
    () =>
      safeFetch('https://example.com/start', {}, 5, async () =>
        new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest/meta-data/' } })
      ),
    /Blocked unsafe or private URL/
  );

  // 8. Redirect loop cap (> 5 hops) -> safeFetch throws
  let hop = 0;
  await assert.rejects(
    () =>
      safeFetch('https://example.com/loop', {}, 5, async () => {
        hop += 1;
        return new Response(null, { status: 302, headers: { location: `https://example.com/loop-${hop}` } });
      }),
    /Too many redirects/
  );

  console.log('✅ ssrf.test.ts passed!');
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
