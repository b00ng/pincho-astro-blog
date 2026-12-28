/**
 * Closed and fully booked dates, read from the restaurant's booking Apps Script
 * with the web app URL and key that the receipts use.
 *
 * Staff keep the dates in the "FullyBooked" tab of the booking sheet. When the
 * script cannot be reached, the last known dates apply, or none: a booking is
 * never refused because of an outage. The same module ships in the Pincho and
 * Salmonoid sites; only the two constants below differ.
 */
import { ictToday } from './bookingReceipt.ts';

const RESTAURANT = 'Pincho';
const HOTLINE = '0949.022.882';

export type BlackoutShift = 'lunch' | 'dinner';

export interface BlackoutDate {
  /** YYYY-MM-DD */
  date: string;
  /** Omitted means the whole day. */
  shift?: BlackoutShift;
  /** The restaurant is closed. Omitted means fully booked. */
  type?: 'closed';
  noteVi?: string;
  noteEn?: string;
}

export interface AvailabilityConfig {
  url: string;
  key: string;
  fetchImpl?: typeof fetch;
  /** The longest wait; never more than 8 seconds. */
  timeoutMs?: number;
}

const SCRIPT_TIMEOUT_MS = 8000;
const CACHE_MS = 60_000;
/** After a failure, wait this long before asking again. */
const RETRY_MS = 15_000;

const cache = new Map<string, { dates: BlackoutDate[]; until: number }>();

/** Clears the in-memory cache (for tests). */
export function clearAvailabilityCache(): void {
  cache.clear();
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const plain = (value: unknown) =>
  text(value).toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === value;
}

function shiftOf(value: unknown): BlackoutShift | undefined {
  const name = plain(value);
  if (['lunch', 'trua', 'buoi trua'].includes(name)) return 'lunch';
  if (['dinner', 'toi', 'buoi toi'].includes(name)) return 'dinner';
  return undefined;
}

/** The script's rows for this restaurant, without past or malformed dates. */
export function normalizeBlackoutDates(rows: unknown, now: Date = new Date()): BlackoutDate[] {
  if (!Array.isArray(rows)) return [];
  const today = ictToday(now);
  const dates: BlackoutDate[] = [];
  for (const row of rows as Record<string, unknown>[]) {
    const date = text(row?.date);
    if (!isDate(date) || date < today) continue;
    if (!['', '*', 'all', 'both', 'tat ca', plain(RESTAURANT)].includes(plain(row.location))) continue;
    const entry: BlackoutDate = { date };
    const shift = shiftOf(row.shift);
    if (shift) entry.shift = shift;
    if (row.type === 'closed') entry.type = 'closed';
    if (text(row.noteVi)) entry.noteVi = text(row.noteVi);
    if (text(row.noteEn)) entry.noteEn = text(row.noteEn);
    dates.push(entry);
  }
  return dates;
}

/** Lunch up to 14:30, dinner from 17:00, as in the booking script. */
function shiftForTime(time = ''): BlackoutShift | undefined {
  if (!/^\d{2}:\d{2}$/.test(time)) return undefined;
  if (time <= '14:30') return 'lunch';
  return time >= '17:00' ? 'dinner' : undefined;
}

const closedFirst = (entries: BlackoutDate[]) =>
  entries.find((entry) => entry.type === 'closed') ?? entries[0] ?? null;

/** What blocks this date and time. Without a time, only a whole-day entry does. */
export function matchBlackout(dates: readonly BlackoutDate[], date: string, time?: string): BlackoutDate | null {
  const shift = shiftForTime(time);
  return closedFirst(dates.filter((entry) => entry.date === date && (!entry.shift || entry.shift === shift)));
}

/** A lunch-only or dinner-only entry on this date, or null. */
export function shiftBlackout(dates: readonly BlackoutDate[], date: string): BlackoutDate | null {
  return closedFirst(dates.filter((entry) => entry.date === date && entry.shift));
}

/** The guest-facing message. A note from the sheet replaces it. */
export function formatBlackoutMessage(entry: BlackoutDate, lang: 'vi' | 'en'): string {
  const note = lang === 'en' ? entry.noteEn : entry.noteVi;
  if (note) return note;
  const closed = entry.type === 'closed';
  if (lang === 'en') {
    const day = new Date(`${entry.date}T00:00:00Z`).toLocaleDateString('en-GB', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
    });
    const meal = entry.shift ? ` for ${entry.shift}` : '';
    return `${RESTAURANT} is ${closed ? 'closed' : 'fully booked'}${meal} on ${day}. ` +
      `Please choose another ${entry.shift ? 'time or date' : 'date'}, or call ${HOTLINE}.`;
  }
  const day = entry.date.split('-').reverse().join('/');
  const meal = entry.shift ? (entry.shift === 'lunch' ? ' buổi trưa' : ' buổi tối') : '';
  return `${RESTAURANT} ${closed ? 'nghỉ' : 'đã kín bàn'}${meal} ngày ${day}. ` +
    `Vui lòng chọn ${entry.shift ? 'giờ hoặc ngày khác' : 'ngày khác'}, hoặc gọi ${HOTLINE}.`;
}

/** The current dates. Never throws. */
export async function getBlackoutDates(cfg: AvailabilityConfig): Promise<BlackoutDate[]> {
  const id = `${cfg.url}\n${cfg.key}`;
  const known = cache.get(id);
  if (known && known.until > Date.now()) return known.dates;
  const waitMs = Math.min(SCRIPT_TIMEOUT_MS, cfg.timeoutMs ?? SCRIPT_TIMEOUT_MS);
  if (waitMs <= 0) return known?.dates ?? [];
  try {
    const res = await (cfg.fetchImpl ?? fetch)(`${cfg.url}?receipt=1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: cfg.key, action: 'blackout_dates' }),
      signal: AbortSignal.timeout(waitMs),
    });
    const answer = (await res.json()) as { ok?: boolean; dates?: unknown };
    if (!res.ok || answer?.ok !== true || !Array.isArray(answer.dates)) throw new Error('refused');
    const dates = normalizeBlackoutDates(answer.dates);
    cache.set(id, { dates, until: Date.now() + CACHE_MS });
    return dates;
  } catch {
    // Neither the answer nor the error is logged: either could hold the URL or key.
    console.warn({ event: 'booking-availability', outcome: 'unavailable' });
    const dates = known?.dates ?? [];
    cache.set(id, { dates, until: Date.now() + RETRY_MS });
    return dates;
  }
}
