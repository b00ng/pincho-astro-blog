// Read-only checks for a production cutover, rollback or retirement.
import assert from 'node:assert/strict';
import { isTestKey } from '../src/lib/turnstile.ts';

const args = process.argv.slice(2);
assert.ok(!args.length || (args.length === 1 && args[0] === '--local'), 'Only --local is supported');
const local = args.length === 1;
const origin = local ? 'http://127.0.0.1:4321' : 'https://www.pincho.vn';
const expectedKey = process.env.PUBLIC_TURNSTILE_SITE_KEY?.trim();

async function get(path, status = 200, base = origin) {
  const response = await fetch(base + path, {
    redirect: 'manual', signal: AbortSignal.timeout(10000), cache: 'no-store',
  });
  assert.equal(response.status, status, `${path} returned HTTP ${response.status}, expected ${status}`);
  return response;
}

async function check(label, run) {
  try {
    await run();
    console.log('PASS', label);
  } catch (error) {
    process.exitCode = 1;
    console.error('FAIL', label, error instanceof assert.AssertionError ? error.message : 'Request or response error');
  }
}

if (!local) {
  await check('apex HTTPS redirect', async () => {
    const path = '/en/book-a-table/?source=routecheck&lang=en';
    const response = await get(path, 307, 'https://pincho.vn');
    assert.ok(response.headers.get('location') === origin + path, 'Wrong destination, path or query');
    await response.body?.cancel();
    await (await get(path)).body?.cancel();
  });
}

for (const prefix of ['/', '/en/']) {
  for (const page of ['', 'contact/', 'book-a-table/', 'reservation/']) {
    const path = prefix + page;
    await check(path, async () => {
      const html = await (await get(path)).text();
      assert.equal(html.split('id="booking-challenge"').length - 1, 1, 'Expected one booking widget');
      assert.match(html.match(/<form\b[^>]*id="booking-form"[^>]*>/)?.[0] ?? '',
        /\saction="\/api\/booking"/, 'Unexpected booking endpoint');
      const key = html.match(/<div\b[^>]*id="booking-challenge"[^>]*data-sitekey="([^"]+)"/)?.[1];
      assert.ok(key && isTestKey(key) === local, 'Missing or inappropriate widget key');
      if (!local) assert.ok(key === expectedKey, 'Check the approved PUBLIC_TURNSTILE_SITE_KEY');
    });
  }
  for (const menu of ['brunch', 'drinks']) {
    await check(prefix + menu, async () => {
      const html = await (await get(prefix + menu + '/')).text();
      const target = prefix + 'menu/' + menu + '/';
      const refresh = html.match(/<meta\b[^>]*http-equiv="refresh"[^>]*>/i)?.[0];
      assert.ok(refresh?.includes('url=' + target + '"'), 'Unexpected menu redirect');
      await (await get(target)).body?.cancel();
    });
  }
  await check(prefix + 'posts/', async () => {
    const html = await (await get(prefix + 'posts/')).text();
    const article = html.match(/href="(\/(?:en\/)?posts\/[^"/]+\/)"/)?.[1];
    assert.ok(article?.startsWith(prefix + 'posts/'), 'Missing article in the requested language');
    await (await get(article)).body?.cancel();
  });
}

for (const [path, type] of [['/favicon.svg', 'image/svg+xml'], ['/menu/Drink-Menu-2026.pdf', 'application/pdf']]) {
  await check(path, async () => {
    const response = await get(path);
    assert.ok(response.headers.get('content-type')?.startsWith(type), 'Unexpected asset type');
    await response.body?.cancel();
  });
}

await check('anonymous booking status', async () => {
  const response = await get('/api/booking-status');
  assert.ok(response.headers.get('cache-control')?.includes('no-store'), 'Status must not be cached');
  assert.ok(!response.headers.has('set-cookie'), 'Anonymous status set a cookie');
  assert.ok((await response.json()).outcome === 'none', 'Unexpected anonymous status');
});
