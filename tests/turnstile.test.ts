import assert from 'node:assert/strict';
import { it } from 'node:test';
import { verifyTurnstile } from '../src/lib/turnstile.ts';

const host = 'www.pincho.vn';
const success = { success: true, hostname: host, action: 'booking', 'error-codes': [] };
const verify = (data: unknown) => verifyTurnstile('token', 'secret', host, async () => Response.json(data));

it('sends only the secret and token to Siteverify with a deadline', async () => {
  const token = 'a'.repeat(2048);
  let call;
  const result = await verifyTurnstile(token, 'secret', host, async (url, init) => {
    call = { url, method: init?.method, body: String(init?.body), bounded: !!init?.signal, redirect: init?.redirect };
    return Response.json(success);
  });
  assert.equal(result, 'verified');
  assert.deepEqual(call, {
    url: 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
    method: 'POST', body: 'secret=secret&response=' + token, bounded: true, redirect: 'manual',
  });
});

it('fails closed on a Siteverify redirect', async () => {
  const redirect = async () => Response.redirect('https://example.org/', 307);
  assert.equal(await verifyTurnstile('token', 'secret', host, redirect), 'unavailable');
});

it('never calls Siteverify with invalid input or a test secret', async () => {
  let calls = 0;
  const send = async () => { calls++; return Response.json(success); };
  for (const token of [undefined, null, 1, [], {}, '', ' ', 'a b', 'a'.repeat(2049)]) {
    assert.equal(await verifyTurnstile(token, 'secret', host, send), 'rejected');
  }
  for (const secret of [undefined, ' ', '1x0000000000000000000000000000000AA']) {
    assert.equal(await verifyTurnstile('token', secret, host, send), 'unavailable');
  }
  assert.equal(calls, 0);
});

it('rejects invalid, expired and reused challenges, including the wrong hostname or action', async () => {
  for (const code of ['invalid-input-response', 'timeout-or-duplicate']) {
    assert.equal(await verify({ success: false, 'error-codes': [code] }), 'rejected');
  }
  assert.equal(await verify({ ...success, hostname: 'preview.example' }), 'rejected');
  assert.equal(await verify({ ...success, action: 'other' }), 'rejected');
  assert.equal(await verify({ ...success, action: undefined }), 'rejected');
});

it('distinguishes broken configuration, malformed replies and provider failures from rejection', async () => {
  for (const data of [null, {}, { success: true }, { ...success, success: 'true' },
    { success: false, 'error-codes': ['invalid-input-secret'] },
    { success: false, 'error-codes': ['internal-error'] }, { ...success, 'error-codes': ['unexpected'] }]) {
    assert.equal(await verify(data), 'unavailable');
  }
  for (const send of [async () => new Response('bad'), async () => Response.json(success, { status: 502 }),
    async () => { throw new DOMException('Timed out', 'TimeoutError'); }]) {
    assert.equal(await verifyTurnstile('token', 'secret', host, send), 'unavailable');
  }
});
