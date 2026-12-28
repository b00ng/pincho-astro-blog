import { formatBlackoutMessage, getBlackoutDates, matchBlackout } from './bookingAvailability.ts';
import { submitWithReceipt, type ReceiptOutcome } from './bookingReceipt.ts';
import { notesWithSpace, parseBooking, postBookingToGoogleForm } from './pinchoBooking.ts';
import { verifyTurnstile } from './turnstile.ts';
import { approvedDestination, type BookingConfig } from './receiptConfig.ts';

type BookingReply =
  | { ok: false; field: string }
  | { ok: false; code: 'verification_failed' | 'verification_unavailable' }
  | { ok: false; code: 'date_unavailable'; type: 'closed' | 'full'; field: 'date'; message: string }
  | { ok: true; outcome: ReceiptOutcome };

function reply(status: number, body: BookingReply) {
  // Only log outcomes chosen by this API, never request data or upstream responses.
  const outcome = body.ok ? body.outcome : 'code' in body ? body.code : 'invalid';
  console.info({ event: 'booking', status, outcome });
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

// An unapproved destination never receives the key; the form then warns about nothing.
export async function handleAvailability(url: URL, config: BookingConfig, fetchImpl: typeof fetch = fetch) {
  const target = await approvedDestination(config, url.hostname);
  if (!target) return Response.json({ ok: false }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  const dates = await getBlackoutDates({ url: target.url, key: target.key, fetchImpl });
  return Response.json({ ok: true, dates }, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=60' } });
}

export async function handleBooking(
  request: Request,
  config: BookingConfig,
  setCookie: (value: string) => void,
  fetchImpl: typeof fetch = fetch,
  sleep?: (ms: number) => Promise<void>,
): Promise<Response> {
  const deadline = Date.now() + 50_000;
  const unavailable = () => reply(503, { ok: false, code: 'verification_unavailable' });
  let body: unknown;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    body = await Promise.race([
      request.json(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Request timed out')), deadline - Date.now());
      }),
    ]);
  } catch {
    return reply(400, { ok: false, field: 'body' });
  } finally {
    clearTimeout(timer);
  }
  const parsed = parseBooking(body);
  if (!parsed.ok) return reply(400, { ok: false, field: parsed.field });

  const destination = await approvedDestination(config, new URL(request.url).hostname);
  if (!destination) return unavailable();
  const { hostname, formUrl, url, key } = destination;
  const token = (body as Record<string, unknown>).cfTurnstileResponse;
  const verification = await verifyTurnstile(token, config.secret, hostname, fetchImpl, deadline - Date.now());
  if (verification === 'rejected') return reply(403, { ok: false, code: 'verification_failed' });
  if (verification !== 'verified') return unavailable();

  const { booking } = parsed;
  // Staff can close a date after the page loaded. Nothing has been claimed or posted yet.
  const blocked = matchBlackout(
    await getBlackoutDates({ url, key, fetchImpl, timeoutMs: deadline - Date.now() }), booking.date, booking.time);
  if (blocked) {
    return reply(409, {
      ok: false, code: 'date_unavailable', type: blocked.type ?? 'full', field: 'date',
      message: formatBlackoutMessage(blocked, (body as Record<string, unknown>).lang === 'en' ? 'en' : 'vi'),
    });
  }
  const result = await submitWithReceipt({
    cfg: { url, key, fetchImpl, sleep, deadline },
    id: booking.receiptId,
    email: booking.email,
    details: [booking.date, booking.time, booking.guests, booking.space, booking.name, booking.phone].join('|'),
    notes: notesWithSpace(booking),
    forward: (notes) => postBookingToGoogleForm(booking, notes, fetchImpl, formUrl, deadline - Date.now(), destination.fields),
  });
  if (result.cookie) setCookie(result.cookie);
  return reply(200, { ok: true, outcome: result.outcome });
}
