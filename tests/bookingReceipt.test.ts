// Verified booking receipts (src/lib/bookingReceipt.ts). The fake booking
// script below follows BookingReceipts.js in the booking-scripts repository.
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  bookingDateError,
  checkReceipt,
  isReceiptId,
  isStaffedNow,
  newReceiptId,
  parseReceiptCookie,
  receiptFingerprint,
  submitWithReceipt,
  tagNotes,
  type ForwardResult,
  type ReceiptConfig,
} from '../src/lib/bookingReceipt.ts';

const ID = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
// The booking-scripts tests pin the same vector.
const VECTOR = { email: ' Guest@Example.com ', fp: '513935c4d2db2d2d984dff1d' };

/** In-memory booking script: claims, releases and statuses. */
class FakeScript {
  receipts = new Map<string, { s: string; fp: string; dh?: string; n?: string }>();
  calls: string[] = [];
  down = false;
  /** Store the next claim, then fail to answer it. */
  loseNextClaimAnswer = false;
  /** What intake decides when the tagged row arrives. */
  onRow: ((id: string) => void) | null = null;
  fetch = (async (_url: string, init: { body: string }) => {
    const req = JSON.parse(init.body);
    this.calls.push(req.action);
    if (this.down) throw new Error('offline');
    if (req.key !== 'site-key') return Response.json({ ok: false, error: 'unauthorized' });
    const rec = this.receipts.get(req.id);
    if (rec && (rec.fp !== req.fp || (req.dh && rec.dh && rec.dh !== req.dh))) {
      return Response.json({ ok: true, status: 'conflict', forward: false });
    }
    if (req.action === 'claim' && (!rec || rec.s === 'reserved')) {
      this.receipts.set(req.id, { s: 'forwarding', fp: req.fp, dh: req.dh, n: req.n });
      if (this.loseNextClaimAnswer) {
        this.loseNextClaimAnswer = false;
        throw new Error('answer lost');
      }
      return Response.json({ ok: true, status: 'forwarding', forward: true });
    }
    if (req.action === 'release' && rec?.s === 'forwarding' && rec.n === req.n) rec.s = 'reserved';
    return Response.json({ ok: true, status: rec?.s ?? 'unknown', forward: false });
  }) as unknown as typeof fetch;
  /** The tagged row reaches intake. */
  arrive(notes: string, outcome = 'received') {
    const id = /\[Ref: ([A-Z2-7]{26})\]/.exec(notes)?.[1];
    const rec = id && this.receipts.get(id);
    if (rec) rec.s = outcome;
  }
}

let script: FakeScript;
let posted: string[];
let cfg: ReceiptConfig;
beforeEach(() => {
  script = new FakeScript();
  posted = [];
  cfg = { url: 'https://script.example/exec', key: 'site-key', fetchImpl: script.fetch, sleep: async () => {}, polls: 2 };
});
/** A Google Form post that the script receives with the given outcome. */
const forwardWith = (result: ForwardResult, rowOutcome: string | null = 'received') => async (notes: string) => {
  posted.push(notes);
  if (result !== 'failed' && rowOutcome) script.arrive(notes, rowOutcome);
  return result;
};
const submit = (forward: (n: string) => Promise<ForwardResult>, o: { id?: unknown; email?: string; details?: string } = {}) =>
  submitWithReceipt({
    cfg, id: o.id ?? ID, email: o.email ?? 'guest@example.com', details: o.details ?? '2026-12-24|19:00|4',
    notes: 'Sinh nhật', forward,
  });

describe('receipt helpers', () => {
  it('makes unpredictable IDs in the script format', () => {
    const ids = new Set(Array.from({ length: 200 }, newReceiptId));
    assert.equal(ids.size, 200);
    for (const id of ids) assert.ok(isReceiptId(id), id);
    assert.ok(!isReceiptId('abc'));
  });

  it('computes the same fingerprint as the booking script', async () => {
    assert.equal(await receiptFingerprint(VECTOR.email), VECTOR.fp);
  });

  it('tags the notes and reads the cookie back', () => {
    assert.equal(tagNotes(' Sinh nhật ', ID), `Sinh nhật [Ref: ${ID}]`);
    assert.equal(tagNotes(undefined, ID), `[Ref: ${ID}]`);
    assert.deepEqual(parseReceiptCookie(`${ID}.${VECTOR.fp}`), { id: ID, fp: VECTOR.fp });
    assert.equal(parseReceiptCookie('nonsense'), null);
    assert.equal(parseReceiptCookie(undefined), null);
  });

  it('accepts booking dates from today in Vietnam up to 180 days', () => {
    const lateEvening = new Date('2026-12-19T18:30:00Z'); // 01:30 on 20 December in ICT
    assert.equal(bookingDateError('2026-12-20', lateEvening), '');
    assert.equal(bookingDateError('2026-12-19', lateEvening), 'past');
    assert.equal(bookingDateError('2027-06-18', lateEvening), '');
    assert.equal(bookingDateError('2027-06-19', lateEvening), 'too_far');
    assert.equal(bookingDateError('2026-02-30', lateEvening), 'format');
    assert.equal(bookingDateError('20/12/2026', lateEvening), 'format');
  });
});

describe('submitting with a receipt', () => {
  it('says received only after the script matches the row', async () => {
    const r = await submit(forwardWith('ok'));
    assert.equal(r.outcome, 'received');
    assert.equal(r.forwarded, true);
    assert.deepEqual(posted, [`Sinh nhật [Ref: ${ID}]`]);
    assert.equal(r.cookie, `${ID}.${VECTOR.fp}`);
  });

  it('does not trust a 200 from Google: an unmatched post stays checking', async () => {
    const r = await submit(forwardWith('ok', null));
    assert.equal(r.outcome, 'checking');
  });

  it('posts once when the guest retries or double-clicks', async () => {
    await submit(forwardWith('ok', null));
    const again = await submit(forwardWith('ok'));
    assert.equal(posted.length, 1);
    assert.equal(again.forwarded, false);
    assert.equal(again.outcome, 'checking');
  });

  it('never posts again after an uncertain post, even when the row is lost', async () => {
    assert.equal((await submit(forwardWith('uncertain', null))).outcome, 'checking');
    assert.equal((await submit(forwardWith('ok'))).outcome, 'checking');
    assert.equal(posted.length, 1);
  });

  it('lets the guest retry a post that Google refused for certain', async () => {
    assert.equal((await submit(forwardWith('failed'))).outcome, 'failed');
    assert.ok(script.calls.includes('release'));
    assert.equal((await submit(forwardWith('ok'))).outcome, 'received');
    assert.equal(posted.length, 2);
  });

  it('reports a refused row and a reused ID', async () => {
    assert.equal((await submit(forwardWith('ok', 'not_accepted'))).outcome, 'not_accepted');
    const other = await submit(forwardWith('ok'), { email: 'someone@example.com' });
    assert.equal(other.outcome, 'conflict');
    assert.equal(other.cookie, undefined);
    assert.equal(posted.length, 1);
  });

  it('releases a claim whose answer was lost, so the retry posts once', async () => {
    script.loseNextClaimAnswer = true;
    assert.equal((await submit(forwardWith('ok'))).outcome, 'unavailable');
    assert.equal(posted.length, 0);
    assert.equal(script.receipts.get(ID)?.s, 'reserved');
    assert.equal((await submit(forwardWith('ok'))).outcome, 'received');
    assert.equal(posted.length, 1);
  });

  it('treats a retry with edited details as a conflict, not a new booking', async () => {
    await submit(forwardWith('ok', null));
    const edited = await submit(forwardWith('ok'), { details: '2026-12-25|19:00|4' });
    assert.equal(edited.outcome, 'conflict');
    assert.equal(posted.length, 1);
  });

  it('lets the guest retry when the script reports nothing on its way', async () => {
    await submit(forwardWith('ok', null));
    script.receipts.get(ID)!.s = 'reserved'; // the forward went stale with no row
    assert.equal((await checkReceipt(cfg, `${ID}.${VECTOR.fp}`)), 'failed');
  });

  it('posts nothing when the booking script is unreachable', async () => {
    script.down = true;
    assert.equal((await submit(forwardWith('ok'))).outcome, 'unavailable');
    assert.equal(posted.length, 0);
  });

  it('makes a new ID when the browser sends none or a malformed one', async () => {
    const r = await submit(forwardWith('ok'), { id: 'bad' });
    assert.equal(r.outcome, 'received');
    assert.notEqual(r.cookie?.split('.')[0], 'bad');
  });

  it('posts the old way, unverified, when receipts are not configured', async () => {
    cfg = { fetchImpl: script.fetch };
    const r = await submit(forwardWith('ok'));
    assert.equal(r.outcome, 'unverified');
    assert.deepEqual(posted, ['Sinh nhật']);
    assert.equal(script.calls.length, 0);
  });
});

describe('checking the session receipt', () => {
  it('reads only the cookie submission', async () => {
    const r = await submit(forwardWith('ok', null));
    assert.equal(await checkReceipt(cfg, r.cookie), 'checking');
    script.arrive(posted[0]);
    assert.equal(await checkReceipt(cfg, r.cookie), 'received');
    assert.equal(await checkReceipt(cfg, undefined), 'none');
    assert.equal(await checkReceipt(cfg, `${newReceiptId()}.${VECTOR.fp}`), 'none');
    assert.equal(await checkReceipt(cfg, r.cookie, ID), 'received', 'the tab that made it');
    assert.equal(await checkReceipt(cfg, r.cookie, newReceiptId()), 'none', 'another tab');
  });
});

describe('staffed hours', () => {
  /** An ICT wall-clock instant. */
  const ict = (h: number, mi = 0) => new Date(Date.UTC(2026, 11, 21, h - 7, mi));

  it('is open from 09:00 to 22:30 ICT, whatever the visitor\'s time zone', () => {
    assert.equal(isStaffedNow(ict(8, 59)), false);
    assert.equal(isStaffedNow(ict(9, 0)), true);
    assert.equal(isStaffedNow(ict(22, 29)), true);
    assert.equal(isStaffedNow(ict(22, 30)), false);
    assert.equal(isStaffedNow(ict(3, 0)), false);
    assert.equal(isStaffedNow(new Date(Date.UTC(2026, 11, 20, 23, 30))), false, '06:30 ICT');
  });
});

it('requires an explicit, consistent forwarding grant and keeps diagnostics local', async (t) => {
  const warnings: string[] = [];
  t.mock.method(console, 'warn', (...args: unknown[]) => warnings.push(args.join(' ')));
  for (const reply of [
    null, [], {}, { ok: true, status: 'forwarding' },
    { ok: true, status: 'forwarding', forward: 'false' },
    { ok: true, status: 'forwarding', forward: 1 },
    { ok: 'true', status: 'forwarding', forward: true },
    { ok: true, status: 'received', forward: true },
    { ok: true, status: 'conflict', forward: true },
    { ok: true, status: 'unrecognized', forward: false },
    { ok: true, status: 'forwarding', forward: true, error: 'private' },
    { ok: false, error: 'private', forward: true },
  ]) {
    cfg.fetchImpl = async () => Response.json(reply);
    const r = await submit(forwardWith('ok'));
    assert.deepEqual(r, { outcome: 'unavailable', forwarded: false });
  }
  assert.equal(posted.length, 0);
  assert.ok(warnings.some(line => line.includes('invalid_response')));
  assert.ok(warnings.some(line => line.includes('refused')));
  assert.ok(warnings.every(line => !line.includes('private')));
});

it('never confirms a malformed status or accepts a forwarding grant during status checks', async () => {
  for (const reply of [null, { ok: true, status: 'received', forward: true }, { ok: 1, status: 'received' }]) {
    cfg.fetchImpl = async () => Response.json(reply);
    assert.equal(await checkReceipt(cfg, `${ID}.${VECTOR.fp}`, ID), 'checking');
  }
});

it('stops before claim or release when the POST budget is exhausted', async () => {
  cfg.deadline = Date.now() - 1;
  assert.equal((await submit(forwardWith('ok'))).outcome, 'unavailable');
  assert.deepEqual(script.calls, []);
  assert.equal(posted.length, 0);

  cfg.deadline = Date.now() + 5000;
  const result = await submit(async () => {
    cfg.deadline = Date.now() - 1;
    return 'failed';
  });
  assert.equal(result.outcome, 'failed');
  assert.deepEqual(script.calls, ['claim']);
});
