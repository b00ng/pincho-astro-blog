/**
 * PINCHO booking requests: server-side validation and the Google Form post.
 * Host-independent; the thin route in src/pages/api/booking.ts calls it.
 *
 * The browser no longer posts to Google directly. The server validates the
 * request, then bookingReceipt.ts claims a receipt and calls
 * postBookingToGoogleForm once.
 */
import { bookingDateError, type ForwardResult } from './bookingReceipt.ts';

export const GOOGLE_FORM_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSetdH6CAmUu1UjvhfWAACyTnxU15-4CKu7y4jrTnbdVj93I7w/formResponse';

/** Bookable times, as offered by ReservationForm.astro. */
export const BOOKING_TIMES = [
  '11:00', '11:30', '12:00', '12:30', '13:00', '13:30',
  '17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00',
];
/** "Trên 10 khách" marks a large group that staff confirm separately. */
export const GUEST_OPTIONS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Trên 10 khách'];
export const DEFAULT_SPACE = 'Để nhà hàng sắp xếp';
export const SPACES = [
  DEFAULT_SPACE,
  'Main Dining — Tầng 2 & 3',
  'Rooftop Garden — Sân thượng',
  'Phòng VIP — Private Room',
  'Quầy Bar — Tapas Counter',
];

export interface PinchoBooking {
  date: string;
  time: string;
  name: string;
  email: string;
  phone: string;
  guests: string;
  space: string;
  notes: string;
  receiptId?: string;
}

export type BookingField = keyof PinchoBooking;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^[+\d][\d\s.()-]{7,39}$/;

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Reads and validates a request body. Returns the booking or the first
 *  invalid field. */
export function parseBooking(
  body: unknown,
  now: Date = new Date(),
): { ok: true; booking: PinchoBooking } | { ok: false; field: BookingField } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const booking: PinchoBooking = {
    date: text(b.date, 10),
    time: text(b.time, 5),
    name: text(b.name, 100),
    email: text(b.email, 200),
    phone: text(b.phone, 40),
    guests: text(b.guests, 20),
    space: text(b.space, 60) || DEFAULT_SPACE,
    notes: text(b.notes, 2000),
    receiptId: text(b.receiptId, 40) || undefined,
  };
  if (bookingDateError(booking.date, now)) return { ok: false, field: 'date' };
  if (!BOOKING_TIMES.includes(booking.time)) return { ok: false, field: 'time' };
  if (booking.name.length < 2) return { ok: false, field: 'name' };
  if (!EMAIL.test(booking.email)) return { ok: false, field: 'email' };
  if (!PHONE.test(booking.phone)) return { ok: false, field: 'phone' };
  if (!GUEST_OPTIONS.includes(booking.guests)) return { ok: false, field: 'guests' };
  if (!SPACES.includes(booking.space)) return { ok: false, field: 'space' };
  return { ok: true, booking };
}

/** The notes as staff have always seen them: a "[Khu vực: ...]" prefix for a
 *  chosen space (read by the booking script's resolveSpace_). */
export function notesWithSpace(booking: PinchoBooking): string {
  const prefix = booking.space !== DEFAULT_SPACE ? `[Khu vực: ${booking.space}]` : '';
  return [prefix, booking.notes].filter(Boolean).join(' ');
}

/** The Google Form fields. Date and time are split as the form requires. */
export function googleFormBody(booking: PinchoBooking, notes: string, fields?: readonly string[]): URLSearchParams {
  const [date, time, name, email, phone, guests, note] = fields ??
    ['410880708', '1144860985', '1791338729', '786937168', '396243041', '1567868327', '404132406'];
  const [year, month, day] = booking.date.split('-');
  const [hour, minute] = booking.time.split(':');
  return new URLSearchParams({
    [`entry.${date}_year`]: String(Number(year)),
    [`entry.${date}_month`]: String(Number(month)),
    [`entry.${date}_day`]: String(Number(day)),
    [`entry.${time}_hour`]: String(Number(hour)),
    [`entry.${time}_minute`]: String(Number(minute)),
    [`entry.${name}`]: booking.name,
    [`entry.${email}`]: booking.email,
    [`entry.${phone}`]: booking.phone,
    [`entry.${guests}`]: booking.guests,
    [`entry.${note}`]: notes,
  });
}

/** Posts the form once. 'failed' is a certain refusal (4xx); a lost answer,
 *  timeout or 5xx is 'uncertain', because the row may exist. */
export async function postBookingToGoogleForm(
  booking: PinchoBooking,
  notes: string,
  fetchImpl: typeof fetch = fetch,
  formUrl = GOOGLE_FORM_URL,
  timeoutMs = 15000,
  fields?: readonly string[],
): Promise<ForwardResult> {
  if (timeoutMs <= 0) return 'failed';
  let res: Response;
  try {
    res = await fetchImpl(formUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: googleFormBody(booking, notes, formUrl === GOOGLE_FORM_URL ? undefined : fields),
      redirect: 'manual',
      signal: AbortSignal.timeout(Math.min(15000, timeoutMs)),
    });
  } catch {
    return 'uncertain';
  }
  if (res.ok) return 'ok';
  return res.status >= 400 && res.status < 500 ? 'failed' : 'uncertain';
}
