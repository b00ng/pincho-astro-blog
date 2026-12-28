import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, it } from 'node:test';
import {
  clearAvailabilityCache, formatBlackoutMessage, getBlackoutDates, matchBlackout,
  normalizeBlackoutDates, shiftBlackout, type BlackoutDate,
} from '../src/lib/bookingAvailability.ts';

// The same file is kept in b00ng/booking-scripts, which pins the script's answer to it.
const feed = JSON.parse(readFileSync(new URL('./fixtures/closed-dates-feed.json', import.meta.url), 'utf8'));
const NOW = new Date('2026-12-27T03:00:00Z');
const cfg = { url: 'https://script.example/exec', key: 'site-key' };
const day = '2027-02-08';

beforeEach(clearAvailabilityCache);

it('reads the script feed', () => {
  assert.deepEqual(normalizeBlackoutDates(feed.answer.dates, NOW).map(d => [d.date, d.shift, d.type, d.noteEn]), [
    ['2027-02-07', undefined, 'closed', 'Closed for Tết'],
    ['2027-02-08', undefined, 'closed', 'Closed for Tết'],
    ['2027-02-09', undefined, 'closed', 'Closed for Tết'],
    ['2027-03-14', 'dinner', 'closed', 'Private event'],
    ['2026-12-31', undefined, undefined, undefined],
    ['2027-02-08', 'lunch', undefined, undefined],
  ]);
});

it('drops past and malformed rows and rows for another place', () => {
  const rows = [
    null, 'x', {}, { date: '2026-12-26' }, { date: '2027-02-30' }, { date: '08/02/2027' },
    { date: day, location: 'Quán khác' }, { date: day, location: 'Tất cả', type: 'party' },
  ];
  assert.deepEqual(normalizeBlackoutDates(rows, NOW), [{ date: day }]);
  assert.deepEqual(normalizeBlackoutDates({}, NOW), []);
});

it('blocks only the closed meal, and lets a closed entry win', () => {
  const full: BlackoutDate = { date: day };
  const lunch: BlackoutDate = { date: day, shift: 'lunch', type: 'closed' };
  assert.equal(matchBlackout([lunch], day, '14:30'), lunch);
  assert.equal(matchBlackout([lunch], day, '19:00'), null);
  assert.equal(matchBlackout([lunch], day), null);
  assert.equal(matchBlackout([lunch], '2027-02-09', '12:00'), null);
  assert.equal(shiftBlackout([lunch], day), lunch);
  assert.equal(matchBlackout([full, lunch], day, '12:00'), lunch);
  assert.equal(matchBlackout([full, lunch], day, '19:00'), full);
});

it('words closed and full dates in both languages, and lets a sheet note replace them', () => {
  const closed: BlackoutDate = { date: day, type: 'closed' };
  const says = (entry: BlackoutDate, lang: 'vi' | 'en', part: string) => {
    const message = formatBlackoutMessage(entry, lang);
    assert.ok(message.includes(part), message);
  };
  says(closed, 'vi', ' nghỉ ngày 08/02/2027. Vui lòng chọn ngày khác');
  says(closed, 'en', ' is closed on 8 February 2027. Please choose another date');
  says({ date: day, shift: 'dinner' }, 'vi', ' đã kín bàn buổi tối ngày 08/02/2027');
  says({ date: day, shift: 'lunch' }, 'en', ' is fully booked for lunch on 8 February 2027. Please choose another time or date');
  assert.equal(formatBlackoutMessage({ ...closed, noteVi: 'Nghỉ Tết' }, 'vi'), 'Nghỉ Tết');
  says({ ...closed, noteVi: 'Nghỉ Tết' }, 'en', 'is closed');
});

it('asks once a minute and keeps the last known dates through a failure', async t => {
  let clock = NOW.getTime();
  t.mock.method(Date, 'now', () => clock);
  t.mock.method(console, 'warn', () => {});
  let calls = 0;
  let answer = () => Response.json({ ok: true, dates: [{ date: '2099-01-01', location: 'Tất cả' }] });
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls++;
    assert.equal(url, cfg.url + '?receipt=1');
    assert.deepEqual(JSON.parse(String(init.body)), { key: cfg.key, action: 'blackout_dates' });
    return answer();
  }) as unknown as typeof fetch;
  const read = () => getBlackoutDates({ ...cfg, fetchImpl });
  const known = [{ date: '2099-01-01' }];
  assert.deepEqual(await read(), known);
  clock += 59_000;
  assert.deepEqual(await read(), known);
  assert.equal(calls, 1);
  for (const failure of [
    () => { throw new Error('offline'); }, () => new Response('<html>', { status: 200 }),
    () => Response.json({ ok: false, error: 'unauthorized' }), () => Response.json({ ok: true }),
  ]) {
    clock += 61_000;
    answer = failure;
    assert.deepEqual(await read(), known);
  }
  assert.equal(calls, 5);
  await read();
  assert.equal(calls, 5, 'a failing script is not asked again at once');
  clock += 61_000;
  answer = () => Response.json({ ok: true, dates: [] });
  assert.deepEqual(await read(), []);
});

it('never logs the key or the script URL', async t => {
  const warn = t.mock.method(console, 'warn', () => {});
  await getBlackoutDates({ ...cfg, fetchImpl: async () => { throw new Error(cfg.url + cfg.key); } });
  assert.deepEqual(warn.mock.calls.map(call => call.arguments), [[{ event: 'booking-availability', outcome: 'unavailable' }]]);
});

it('gives up after the time it is given', async t => {
  t.mock.method(console, 'warn', () => {});
  const fetchImpl = ((_url: string, init: RequestInit) => new Promise((_, reject) => {
    init.signal!.addEventListener('abort', () => reject(init.signal!.reason));
  })) as unknown as typeof fetch;
  const start = Date.now();
  const keepAlive = setTimeout(() => {}, 5000); // AbortSignal timers alone do not keep Node running.
  assert.deepEqual(await getBlackoutDates({ ...cfg, fetchImpl, timeoutMs: 20 }), []);
  clearTimeout(keepAlive);
  assert.ok(Date.now() - start < 3000);
  assert.deepEqual(await getBlackoutDates({ ...cfg, key: 'other', fetchImpl, timeoutMs: -1 }), []);
});
