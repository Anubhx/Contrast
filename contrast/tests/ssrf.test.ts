import assert from 'node:assert/strict';
import { isPrivateIp, isSafePublicUrl } from '../lib/ssrf';

async function run() {
  // Direct private IPs
  for (const ip of ['127.0.0.1', '10.0.0.5', '172.16.0.1', '192.168.1.1', '169.254.169.254', '::1', 'fe80::1', 'fd00::1']) {
    assert.equal(isPrivateIp(ip), true, `Expected ${ip} to be private`);
  }

  // IPv4-mapped IPv6
  assert.equal(isPrivateIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateIp('::ffff:7f00:1'), true);
  assert.equal(isPrivateIp('::ffff:169.254.169.254'), true);
  assert.equal(isPrivateIp('93.184.216.34'), false);

  // URL encoding tricks (URL constructor normalizes decimal/hex IPv4 forms)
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

  // DNS rebinding / hostname resolving to private IP
  const rebindOk = await isSafePublicUrl(
    new URL('https://evil.example.com'),
    async () => [{ address: '169.254.169.254' }]
  );
  assert.equal(rebindOk, false);

  // Public hostname resolving to public IP
  const publicOk = await isSafePublicUrl(
    new URL('https://example.com'),
    async () => [{ address: '93.184.216.34' }]
  );
  assert.equal(publicOk, true);

  console.log('✅ ssrf.test.ts passed!');
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
