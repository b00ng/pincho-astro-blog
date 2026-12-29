import assert from 'node:assert/strict';
import { beforeEach, it } from 'node:test';
import { createHash } from 'node:crypto';
import { clearAvailabilityCache } from '../src/lib/bookingAvailability.ts';
import { handleAvailability, handleBooking } from '../src/lib/bookingRoute.ts';
import { receiptConfig, type BookingConfig } from '../src/lib/receiptConfig.ts';
import { ictToday, parseReceiptCookie } from '../src/lib/bookingReceipt.ts';
import { GOOGLE_FORM_URL } from '../src/lib/pinchoBooking.ts';

const hostname = 'staging.example';
function pin(settings: { environment: string; hostname: string; formUrl: string; url: string; stagingFields?: string }) {
  const parts = [settings.environment, settings.hostname, settings.formUrl, settings.url];
  if (settings.stagingFields) parts.push(settings.stagingFields);
  return createHash('sha256').update(parts.join('\n')).digest('hex');
}
const staging = {
  environment: 'staging',
  hostname, secret: 'turnstile-secret',
  formUrl: 'https://docs.google.com/forms/d/e/isolated/formResponse',
  url: 'https://script.google.com/macros/s/isolated/exec', key: 'receipt-key',
};
const isolated = { ...staging, stagingFields: '["101","102","103","104","105","106","107"]' };
const config = { ...isolated, destinationHash: pin(isolated) };
const live = {
  ...staging, environment: 'production', hostname: 'www.pincho.vn',
  formUrl: GOOGLE_FORM_URL, url: 'https://script.google.com/macros/s/live/exec',
};
const production = { ...live, destinationHash: pin(live) };
const booking = {
  date: ictToday(), time: '19:00', name: 'Example Guest', phone: '0000000000',
  email: 'guest@example.com', guests: '2', receiptId: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  cfTurnstileResponse: 'unique-challenge-token',
};
const verified = { success: true, action: 'booking', hostname };
const siteverify = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

beforeEach(clearAvailabilityCache);

function client(send: typeof fetch, host = hostname) {
  const calls: string[] = [];
  const cookies: string[] = [];
  async function post(body: unknown, settings: BookingConfig = config) {
    const request = new Request(`https://${host}/api/booking`, {
      method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    const res = await handleBooking(request, settings, value => cookies.push(value), (url, init) => {
      calls.push(String(url));
      return send(url, init);
    }, async () => {});
    assert.equal(res.headers.get('cache-control'), 'no-store');
    return { status: res.status, body: await res.json() };
  }
  return { post, calls, cookies };
}

it('rejects malformed JSON and invalid booking fields before checking a token', async () => {
  const c = client(async () => Response.json(verified));
  assert.deepEqual(await c.post('{'), { status: 400, body: { ok: false, field: 'body' } });
  assert.deepEqual(await c.post({ ...booking, email: '' }), { status: 400, body: { ok: false, field: 'email' } });
  assert.deepEqual(c.calls, []);
  assert.deepEqual(c.cookies, []);
});

it('stops invalid challenges without a receipt claim, cookie or Google post', async () => {
  const rejected = { status: 403, body: { ok: false, code: 'verification_failed' } };
  const c = client(async () => Response.json(verified));
  for (const token of [undefined, {}, ' ', 'x'.repeat(2049)]) {
    assert.deepEqual(await c.post({ ...booking, cfTurnstileResponse: token }), rejected);
  }
  assert.deepEqual(c.calls, []);
  assert.deepEqual(c.cookies, []);
  for (const decision of [
    { success: false, 'error-codes': ['timeout-or-duplicate'] },
    { success: false, 'error-codes': ['invalid-input-response'] },
    { ...verified, hostname: 'www.pincho.vn' }, { ...verified, action: 'login' },
  ]) {
    const c = client(async () => Response.json(decision));
    assert.deepEqual(await c.post(booking), rejected);
    assert.deepEqual(c.calls, [siteverify]);
    assert.deepEqual(c.cookies, []);
  }
});

it('blocks incomplete settings and live Form use on preview, even with browser overrides', async () => {
  const c = client(async () => Response.json(verified));
  for (const settings of [
    ...Object.keys(config).map(key => ({ ...config, [key]: '' })),
    { ...config, formUrl: GOOGLE_FORM_URL }, { ...config, hostname: 'www.pincho.vn' },
    { ...config, formUrl: 'https://example.com' }, { ...config, url: 'https://example.com/exec' },
  ]) {
    assert.deepEqual(await c.post({ ...booking, ...config }, settings), {
      status: 503, body: { ok: false, code: 'verification_unavailable' },
    });
  }
  assert.deepEqual(c.calls, []);
  assert.deepEqual(c.cookies, []);
});

it('rejects invalid, reordered or mixed staging fields before contacting any service', async () => {
  const c = client(async () => Response.json(verified));
  for (const stagingFields of ['bad', '[]', '["1","1","3","4","5","6","7"]', '["a","2","3","4","5","6","7"]']) {
    const settings = { ...config, stagingFields };
    assert.equal((await c.post(booking, { ...settings, destinationHash: pin(settings) })).status, 503);
  }
  const shuffled = JSON.stringify(JSON.parse(config.stagingFields).reverse());
  assert.equal((await c.post(booking, { ...config, stagingFields: shuffled })).status, 503);
  assert.deepEqual(c.calls, []);
  const liveClient = client(async () => Response.json(verified), live.hostname);
  assert.equal((await liveClient.post(booking, { ...production, stagingFields: config.stagingFields })).status, 503);
  assert.deepEqual(liveClient.calls, []);
});

it('returns a sanitized 503 for provider failures without downstream work', async () => {
  for (const send of [async () => { throw Error('private'); }, async () => Response.json(null),
    async () => Response.json({ success: false, 'error-codes': ['invalid-input-secret'] })]) {
    const c = client(send);
    assert.deepEqual(await c.post(booking), { status: 503, body: { ok: false, code: 'verification_unavailable' } });
    assert.deepEqual(c.calls, [siteverify]);
    assert.deepEqual(c.cookies, []);
  }
});

it('uses fresh challenges and one matched row for concurrent same-ID submissions', async () => {
  const tokens: string[] = [];
  const downstream: string[] = [];
  let claimed = false;
  let matched = false;
  const c = client(async (url, init) => {
    if (url === siteverify) {
      tokens.push((init!.body as URLSearchParams).get('response')!);
      return Response.json(verified);
    }
    downstream.push(String(init?.body));
    if (url === config.formUrl) {
      const fields = init!.body as URLSearchParams;
      matched = fields.get('entry.107') === `[Ref: ${booking.receiptId}]` &&
        fields.get('entry.104') === booking.email && fields.get('entry.102_hour') === '19' &&
        fields.get('entry.101_year') === booking.date.slice(0, 4) && !fields.has('entry.404132406');
      return new Response();
    }
    const { action } = JSON.parse(String(init?.body));
    const forward = action === 'claim' && !claimed;
    if (forward) claimed = true;
    return Response.json({ ok: true, status: matched ? 'received' : 'forwarding', forward });
  });
  const results = await Promise.all([booking.cfTurnstileResponse, 'another-token'].map(cfTurnstileResponse =>
    c.post({ ...booking, formUrl: GOOGLE_FORM_URL, stagingFields: '[]', cfTurnstileResponse })));
  assert.deepEqual(tokens.sort(), ['another-token', booking.cfTurnstileResponse]);
  assert.equal(c.calls.filter(url => url === config.formUrl).length, 1);
  assert.ok(!c.calls.includes(GOOGLE_FORM_URL));
  assert.ok(downstream.every(body => tokens.every(token => !body.includes(token))));
  assert.ok(matched);
  assert.ok(results.some(r => r.body.outcome === 'received'));
  assert.ok(results.every(r => ['received', 'checking'].includes(r.body.outcome)));
  assert.equal(c.cookies.length, 2);
  assert.ok(c.cookies.every(value => parseReceiptCookie(value)?.id === booking.receiptId));
});

it('refuses cross-environment receipt URLs, alternate hosts and changed target pins before verification', async () => {
  for (const [current, other] of [[config, production], [production, config]]) {
    const c = client(async () => Response.json(verified), current.hostname);
    for (const settings of [
      { ...current, url: other.url },
      { ...current, formUrl: other.formUrl },
      { ...current, environment: other.environment },
      { ...current, destinationHash: other.destinationHash },
      { ...current, url: 'https://script.google.com/macros/s/unapproved/exec' },
      other,
    ]) {
      assert.equal((await c.post(booking, settings)).status, 503);
    }
    assert.deepEqual(c.calls, []);
    assert.deepEqual(c.cookies, []);
  }
  const env: Record<string, string> = { VERCEL_ENV: 'preview', BOOKING_ENVIRONMENT: 'production' };
  assert.deepEqual(receiptConfig(name => env[name]), {});
});

it('uses the approved production endpoints only on www and ignores destinations in JSON', async () => {
  const c = client(async (url, init) => {
    if (url === siteverify) return Response.json({ ...verified, hostname: live.hostname });
    if (url === GOOGLE_FORM_URL) return new Response();
    const claim = JSON.parse(String(init?.body)).action === 'claim';
    return Response.json({ ok: true, forward: claim, status: claim ? 'forwarding' : 'received' });
  }, live.hostname);
  const reply = await c.post({ ...booking, ...config }, production);
  assert.equal(reply.body.outcome, 'received');
  assert.deepEqual(c.calls, [siteverify, ...Array(2).fill(live.url + '?receipt=1'), GOOGLE_FORM_URL, live.url + '?receipt=1']);
});

it('recovers the same matched row after a lost reply and an unavailable retry', async () => {
  const tokens: string[] = [];
  const ids: string[] = [];
  let claims = 0;
  let posts = 0;
  const c = client(async (url, init) => {
    if (url === siteverify) {
      tokens.push((init!.body as URLSearchParams).get('response')!);
      return Response.json(verified);
    }
    if (url === config.formUrl) {
      posts++;
      return new Response(null, { status: 503 });
    }
    const { action, id } = JSON.parse(String(init?.body));
    if (action === 'blackout_dates') return Response.json({ ok: true, dates: [] });
    ids.push(id);
    if (action === 'claim') claims++;
    if (claims === 2) throw new Error('unavailable');
    return Response.json({
      ok: true, forward: action === 'claim' && claims === 1,
      status: claims === 3 ? 'received' : 'forwarding',
    });
  });
  for (const outcome of ['checking', 'unavailable', 'received']) {
    const reply = await c.post({ ...booking, cfTurnstileResponse: 'token-' + outcome });
    assert.equal(reply.body.outcome, outcome);
  }
  assert.equal(new Set(tokens).size, 3);
  assert.deepEqual([...new Set(ids)], [booking.receiptId]);
  assert.equal(posts, 1);
});

it('returns checking with a cookie when slow dependencies use the remaining poll budget', async (t) => {
  const start = Date.now();
  const now = t.mock.method(Date, 'now', () => start);
  // Account for a slow request body, claim and Google response without real sleeps.
  const send = async (url: RequestInfo | URL) => {
    if (url === siteverify) return Response.json(verified);
    if (url === config.formUrl) {
      now.mock.mockImplementation(() => start + 49_000);
      return new Response(null, { status: 503 });
    }
    return Response.json({ ok: true, forward: true, status: 'forwarding' });
  };
  const slow = client(send);
  assert.equal((await slow.post(booking)).body.outcome, 'checking');
  assert.equal(slow.calls.length, 4);
  assert.equal(parseReceiptCookie(slow.cookies[0])?.id, booking.receiptId);
});

it('logs only fixed booking event fields when verification fails', async (t) => {
  const log = t.mock.method(console, 'info', () => {});
  const c = client(async () => Response.json({ success: false, 'error-codes': ['invalid-input-response'] }));
  await c.post(booking);
  await c.post({ ...booking, email: '' });
  assert.deepEqual(log.mock.calls.map(call => call.arguments), [
    [{ event: 'booking', status: 403, outcome: 'verification_failed' }],
    [{ event: 'booking', status: 400, outcome: 'invalid' }],
  ]);
});

/** Answers blackout_dates with `dates` and everything else like a working script. */
function scriptWith(dates: unknown[] | (() => Response)): typeof fetch {
  let matched = false;
  return async (url, init) => {
    if (url === siteverify) return Response.json(verified);
    if (url === config.formUrl) {
      matched = true;
      return new Response();
    }
    const { action, key } = JSON.parse(String(init?.body));
    assert.equal(key, config.key);
    if (action === 'blackout_dates') return typeof dates === 'function' ? dates() : Response.json({ ok: true, dates });
    return Response.json({ ok: true, status: matched ? 'received' : 'forwarding', forward: action === 'claim' && !matched });
  };
}
const closedLunch = { date: booking.date, location: 'Tất cả', shift: 'Trưa', type: 'closed' };

it('refuses a closed or full date before any receipt claim or Form post, in the page language', async () => {
  const day = booking.date.split('-').reverse().join('/');
  for (const [entry, lang, type, message] of [
    [{ type: 'closed' }, 'vi', 'closed', `nghỉ ngày ${day}`], [{ type: 'closed' }, 'en', 'closed', 'is closed on'],
    [{}, 'en', 'full', 'is fully booked on'], [{}, 'fr', 'full', 'đã kín bàn'], [{}, { a: 1 }, 'full', 'đã kín bàn'],
    [{ type: 'closed', noteEn: 'Private event' }, 'en', 'closed', 'Private event'],
  ] as const) {
    clearAvailabilityCache();
    const c = client(scriptWith([{ date: booking.date, location: 'Tất cả', ...entry }]));
    const { status, body } = await c.post({ ...booking, lang });
    assert.equal(status, 409);
    assert.ok(body.message.includes(message), body.message);
    assert.deepEqual({ ...body, message: '' }, { ok: false, code: 'date_unavailable', type, field: 'date', message: '' });
    assert.deepEqual(c.calls, [siteverify, config.url + '?receipt=1']);
    assert.deepEqual(c.cookies, []);
  }
});

it('still takes dinner when only lunch is closed', async () => {
  const c = client(scriptWith([closedLunch]));
  assert.equal((await c.post({ ...booking, time: '12:00' })).status, 409);
  assert.equal((await c.post(booking)).body.outcome, 'received');
});

it('does not ask for closed dates when the challenge fails', async () => {
  const c = client(async () => Response.json({ success: false, 'error-codes': ['invalid-input-response'] }));
  assert.equal((await c.post(booking)).status, 403);
  assert.deepEqual(c.calls, [siteverify]);
});

it('takes the booking when the closed dates cannot be read', async t => {
  t.mock.method(console, 'warn', () => {});
  for (const fail of [
    () => { throw new DOMException('slow', 'TimeoutError'); }, () => Response.json({ ok: false, error: 'unauthorized' }),
    () => Response.json({ ok: false, error: 'bad_request' }), () => new Response('error page', { status: 500 }),
  ]) {
    clearAvailabilityCache();
    assert.equal((await client(scriptWith(fail)).post(booking)).body.outcome, 'received');
  }
});

it('serves the dates to the form, and nothing from an unapproved destination', async () => {
  const calls: string[] = [];
  const send = scriptWith([closedLunch]);
  const ask = (host: string, settings: BookingConfig) => handleAvailability(
    new URL(`https://${host}/api/booking-availability`), settings, (url, init) => { calls.push(String(url)); return send(url, init); });
  for (const [host, settings] of [
    [hostname, { ...config, url: 'https://script.google.com/macros/s/unapproved/exec' }], ['other.example', config], [hostname, {}],
  ] as const) {
    const refused = await ask(host, settings);
    assert.equal(refused.status, 503);
    assert.deepEqual(await refused.json(), { ok: false });
  }
  assert.deepEqual(calls, []);
  const res = await ask(hostname, config);
  assert.match(res.headers.get('cache-control')!, /max-age=60/);
  assert.deepEqual(await res.json(), { ok: true, dates: [{ date: booking.date, shift: 'lunch', type: 'closed' }] });
});
