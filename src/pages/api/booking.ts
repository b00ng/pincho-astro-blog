// Booking requests from ReservationForm.astro. Validates, then posts the
// Google Form once through a verified receipt (src/lib/bookingReceipt.ts).
import type { APIRoute } from 'astro';
import { RECEIPT_COOKIE, submitWithReceipt } from '../../lib/bookingReceipt.ts';
import { notesWithSpace, parseBooking, postBookingToGoogleForm } from '../../lib/pinchoBooking.ts';
import { receiptConfig } from '../../lib/receiptConfig.ts';

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies }) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, field: 'body' }, { status: 400 });
  }
  const parsed = parseBooking(body);
  if (!parsed.ok) return Response.json({ ok: false, field: parsed.field }, { status: 400 });
  const { booking } = parsed;

  const result = await submitWithReceipt({
    cfg: receiptConfig(),
    id: booking.receiptId,
    email: booking.email,
    details: [booking.date, booking.time, booking.guests, booking.space, booking.name, booking.phone].join('|'),
    notes: notesWithSpace(booking),
    forward: (notes) => postBookingToGoogleForm(booking, notes),
  });
  if (result.cookie) {
    cookies.set(RECEIPT_COOKIE, result.cookie, {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/',
      maxAge: 3 * 24 * 3600,
    });
  }
  return Response.json({ ok: true, outcome: result.outcome });
};
