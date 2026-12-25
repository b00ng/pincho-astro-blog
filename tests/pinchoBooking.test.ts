// Server-side booking validation and the Google Form post (src/lib/pinchoBooking.ts).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  googleFormBody,
  notesWithSpace,
  parseBooking,
  postBookingToGoogleForm,
  type PinchoBooking,
} from '../src/lib/pinchoBooking.ts';

const NOW = new Date('2026-12-19T10:00:00Z');
const valid = {
  date: '2026-12-24', time: '19:00', name: 'Nguyễn Văn A', email: 'guest@example.com',
  phone: '0912 345 678', guests: '4', space: 'Rooftop Garden — Sân thượng', notes: 'Sinh nhật',
  receiptId: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
};
const booking = (o: Partial<typeof valid> = {}) => {
  const r = parseBooking({ ...valid, ...o }, NOW);
  assert.ok(r.ok);
  return r.booking;
};

describe('validating a booking request', () => {
  it('accepts the form as offered, including large groups', () => {
    assert.equal(booking().guests, '4');
    assert.equal(booking({ guests: 'Trên 10 khách' }).guests, 'Trên 10 khách');
    assert.equal(booking({ space: '' }).space, 'Để nhà hàng sắp xếp');
  });

  it('names the first invalid field', () => {
    const cases: [Partial<typeof valid>, string][] = [
      [{ date: '2026-12-18' }, 'date'],
      [{ date: '24/12/2026' }, 'date'],
      [{ time: '15:00' }, 'time'],
      [{ name: 'A' }, 'name'],
      [{ email: 'guest@example' }, 'email'],
      [{ phone: '12' }, 'phone'],
      [{ guests: '0' }, 'guests'],
      [{ space: 'Kitchen' }, 'space'],
    ];
    for (const [o, field] of cases) {
      assert.deepEqual(parseBooking({ ...valid, ...o }, NOW), { ok: false, field }, JSON.stringify(o));
    }
    assert.deepEqual(parseBooking(null, NOW), { ok: false, field: 'date' });
  });

  it('uses Vietnam time for today', () => {
    const lateEvening = new Date('2026-12-23T18:00:00Z'); // 01:00 on 24 December in ICT
    assert.ok(parseBooking({ ...valid, date: '2026-12-24' }, lateEvening).ok);
    assert.deepEqual(parseBooking({ ...valid, date: '2026-12-23' }, lateEvening), { ok: false, field: 'date' });
  });
});

describe('the Google Form post', () => {
  it('keeps the space prefix the booking script reads', () => {
    assert.equal(notesWithSpace(booking()), '[Khu vực: Rooftop Garden — Sân thượng] Sinh nhật');
    assert.equal(notesWithSpace(booking({ space: '', notes: '' })), '');
  });

  it('splits date and time as the form requires', () => {
    const body = googleFormBody(booking({ date: '2027-01-05', time: '11:30' }), 'notes [Ref: X]');
    assert.equal(body.get('entry.410880708_year'), '2027');
    assert.equal(body.get('entry.410880708_month'), '1');
    assert.equal(body.get('entry.410880708_day'), '5');
    assert.equal(body.get('entry.1144860985_hour'), '11');
    assert.equal(body.get('entry.1144860985_minute'), '30');
    assert.equal(body.get('entry.786937168'), 'guest@example.com');
    assert.equal(body.get('entry.404132406'), 'notes [Ref: X]');
  });

  it('treats only a 4xx as a certain refusal', async () => {
    const b: PinchoBooking = booking();
    const answer = (status: number) => (async () => new Response('', { status })) as unknown as typeof fetch;
    assert.equal(await postBookingToGoogleForm(b, '', answer(200)), 'ok');
    assert.equal(await postBookingToGoogleForm(b, '', answer(400)), 'failed');
    assert.equal(await postBookingToGoogleForm(b, '', answer(503)), 'uncertain');
    const offline = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
    assert.equal(await postBookingToGoogleForm(b, '', offline), 'uncertain');
  });
});

it('uses the server-selected Google Form with the original fields and no redirect replay', async () => {
  const isolated = 'https://docs.google.com/forms/d/e/isolated/formResponse';
  const sent: unknown[] = [];
  const send: typeof fetch = async (url, init) => {
    sent.push([url, String(init?.body), init?.redirect]);
    return new Response(null, { status: 307 });
  };
  const guest = booking();
  assert.equal(await postBookingToGoogleForm(guest, 'tag', send, isolated), 'uncertain');
  assert.equal(await postBookingToGoogleForm(guest, 'tag', send, isolated, 0), 'failed');
  assert.deepEqual(sent, [[isolated, String(googleFormBody(guest, 'tag')), 'manual']]);
});
