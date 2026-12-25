/**
 * Verified Pincho booking receipts. Keep the shared Apps Script wire format.
 *
 * A guest sees "received" only after the restaurant's booking script has
 * matched their Google Form row. The browser makes one receipt ID per form
 * fill and resends it on every retry. The server:
 *   1. claims the ID with the booking script (only the first claim may post
 *      the form; a retry gets the current status instead). The claim carries
 *      a nonce for this request, so this request alone can release it when it
 *      did not post, and a hash of the booking details, so a retry with
 *      edited details is a conflict rather than a different booking;
 *   2. posts the Google Form once, with "[Ref: <ID>]" appended to the notes;
 *   3. asks the script for the status until the row is matched.
 * An HTTP 200 from Google is not proof: Google answers 200 to rejected
 * submissions too. Only the script's "received" is.
 *
 * The script side is BookingReceipts.js in the booking-scripts repository.
 * Both sides compute the fingerprint as the first 24 hex characters of
 * SHA-256 over the trimmed, lower-case guest email.
 *
 * Nothing here logs guest details. Host specifics (cookies, secrets) stay in
 * the thin route that calls these functions.
 */

export const RECEIPT_COOKIE = 'booking_receipt';
const ID_PATTERN = /^[A-Z2-7]{26}$/;
const FP_PATTERN = /^[0-9a-f]{24}$/;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** What the guest is told. */
export type ReceiptOutcome =
  /** The script matched the row: the request is with the restaurant. */
  | 'received'
  /** Posted, not matched yet: keep asking, then show the hotline. */
  | 'checking'
  /** The row arrived but was refused (invalid or a different guest). */
  | 'not_accepted'
  /** The ID belongs to another submission: start a new one. */
  | 'conflict'
  /** Google refused the post for certain: the guest may try again. */
  | 'failed'
  /** The booking script could not be reached: nothing was posted. */
  | 'unavailable'
  /** Receipts are not configured: posted the old way, not verified. */
  | 'unverified';

/** Shorter than the server's wait: the script waits at most 5 s for its lock. */
const SCRIPT_TIMEOUT_MS = 15000;

export interface ReceiptConfig {
  /** The booking script's web app URL. */
  url?: string;
  /** The script's RECEIPT_API_KEY. */
  key?: string;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  /** Status checks after posting, before answering "checking". */
  polls?: number;
  pollMs?: number;
  timeoutMs?: number;
  /** Absolute POST deadline, in milliseconds since the epoch. */
  deadline?: number;
}

/** The result of posting the Google Form. */
export type ForwardResult = 'ok' | 'failed' | 'uncertain';

/** A new receipt ID: 26 base32 characters, 130 random bits. */
export function newReceiptId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(17));
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5 && out.length < 26) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out;
}

export function isReceiptId(id: unknown): id is string {
  return typeof id === 'string' && ID_PATTERN.test(id);
}

async function sha256Hex24(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

export async function receiptFingerprint(email: string): Promise<string> {
  return sha256Hex24(email.trim().toLowerCase());
}

function newNonce(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** The notes as posted to the Google Form. The script strips the tag. */
export function tagNotes(notes: string | undefined, id: string): string {
  return `${(notes ?? '').trim()} [Ref: ${id}]`.trim();
}

export function formatReceiptCookie(id: string, fp: string): string {
  return `${id}.${fp}`;
}

export function parseReceiptCookie(value: string | undefined): { id: string; fp: string } | null {
  const [id, fp] = String(value ?? '').split('.');
  return isReceiptId(id) && FP_PATTERN.test(fp ?? '') ? { id, fp } : null;
}

const SCRIPT_STATUSES = ['forwarding', 'received', 'not_accepted', 'mismatch', 'reserved', 'conflict', 'unknown'];

type ScriptAnswer = { ok: false } | { ok: true; status: string; forward: boolean };

async function askScript(
  cfg: ReceiptConfig,
  action: 'claim' | 'release' | 'status',
  id: string,
  fp: string,
  extra: { n?: string; dh?: string } = {},
): Promise<ScriptAnswer> {
  const timeout = Math.min(cfg.timeoutMs ?? SCRIPT_TIMEOUT_MS, (cfg.deadline ?? Infinity) - Date.now());
  if (timeout <= 0) return { ok: false };
  try {
    const res = await (cfg.fetchImpl ?? fetch)(`${cfg.url}${cfg.url!.includes('?') ? '&' : '?'}receipt=1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: cfg.key, action, id, fp, ...extra }),
      redirect: 'follow',
      signal: AbortSignal.timeout(timeout),
    });
    if (!res.ok) {
      console.warn('[booking-receipt]', action, 'http_error');
      return { ok: false };
    }
    const data = await res.json() as Record<string, unknown> | null;
    if (data?.ok === false) {
      if (data.error !== 'busy') console.warn('[booking-receipt]', action, 'refused');
      return { ok: false };
    }
    if (data?.ok !== true || typeof data.status !== 'string' || !SCRIPT_STATUSES.includes(data.status) ||
        typeof data.forward !== 'boolean' || data.error !== undefined ||
        (data.forward && (action !== 'claim' || data.status !== 'forwarding'))) {
      console.warn('[booking-receipt]', action, 'invalid_response');
      return { ok: false };
    }
    return { ok: true, status: data.status, forward: data.forward };
  } catch {
    return { ok: false };
  }
}

function outcomeOf(status: string | undefined): ReceiptOutcome {
  if (status === 'received') return 'received';
  if (status === 'not_accepted' || status === 'mismatch') return 'not_accepted';
  if (status === 'conflict') return 'conflict';
  // Pincho's receipt endpoint must reserve this status for an explicit release.
  if (status === 'reserved') return 'failed';
  return 'checking';
}

async function pollStatus(cfg: ReceiptConfig, id: string, fp: string): Promise<ReceiptOutcome> {
  const sleep = cfg.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  for (let i = 0; i < (cfg.polls ?? 3); i++) {
    const delay = cfg.pollMs ?? 2000;
    if (cfg.deadline !== undefined && Date.now() + delay >= cfg.deadline) break;
    await sleep(delay);
    const answer = await askScript(cfg, 'status', id, fp);
    if (!answer.ok) continue;
    const outcome = outcomeOf(answer.status);
    if (outcome !== 'checking') return outcome;
  }
  return 'checking';
}

export interface SubmitResult {
  outcome: ReceiptOutcome;
  /** Set as the session's receipt cookie when present. */
  cookie?: string;
  /** True when this request posted the form (for one-time side effects). */
  forwarded: boolean;
}

/**
 * Claims, posts once and checks one submission. `forward` posts the Google
 * Form with the given notes and reports ok, failed (certain refusal, safe to
 * retry) or uncertain (timeout or lost answer: never posted again).
 */
export async function submitWithReceipt(opts: {
  cfg: ReceiptConfig;
  id: unknown;
  email: string;
  /** Everything that defines the booking (date, time, party, place...). */
  details: string;
  notes: string | undefined;
  forward: (notes: string) => Promise<ForwardResult>;
}): Promise<SubmitResult> {
  const { cfg } = opts;
  if (!cfg.url || !cfg.key) {
    const result = await opts.forward((opts.notes ?? '').trim());
    return { outcome: result === 'failed' ? 'failed' : 'unverified', forwarded: result !== 'failed' };
  }
  const id = isReceiptId(opts.id) ? opts.id : newReceiptId();
  const fp = await receiptFingerprint(opts.email);
  const n = newNonce();
  const cookie = formatReceiptCookie(id, fp);
  const claim = await askScript(cfg, 'claim', id, fp, { n, dh: await sha256Hex24(opts.details) });
  if (!claim.ok) {
    // The claim may have been stored with its answer lost. Nothing was
    // posted, so release it; only this request's nonce can.
    await askScript(cfg, 'release', id, fp, { n });
    return { outcome: 'unavailable', forwarded: false };
  }
  if (!claim.forward) {
    const outcome = outcomeOf(claim.status);
    if (outcome === 'conflict') return { outcome, forwarded: false };
    return { outcome: outcome === 'checking' ? await pollStatus(cfg, id, fp) : outcome, cookie, forwarded: false };
  }
  const result = await opts.forward(tagNotes(opts.notes, id));
  if (result === 'failed') {
    await askScript(cfg, 'release', id, fp, { n });
    return { outcome: 'failed', cookie, forwarded: false };
  }
  return { outcome: await pollStatus(cfg, id, fp), cookie, forwarded: true };
}

/** The status of this browser's submission, read from its cookie. `id` is
 *  the asking tab's receipt ID: another tab's newer booking answers 'none'. */
export async function checkReceipt(
  cfg: ReceiptConfig,
  cookieValue: string | undefined,
  id?: unknown,
): Promise<ReceiptOutcome | 'none'> {
  const parsed = parseReceiptCookie(cookieValue);
  if (!parsed || !cfg.url || !cfg.key) return 'none';
  if (id !== undefined && id !== parsed.id) return 'none';
  const answer = await askScript(cfg, 'status', parsed.id, parsed.fp);
  if (!answer.ok) return 'checking';
  const outcome = outcomeOf(answer.status);
  return answer.status === 'unknown' ? 'none' : outcome;
}

/** Staff process requests between 09:00 and 22:30 ICT, every day. The
 *  booking scripts' reminders count the same window. */
export const STAFFED_HOURS = '09:00–22:30';

/** True while staff are on shift (09:00 to 22:30 ICT), whatever the
 *  visitor's own time zone. */
export function isStaffedNow(now: Date = new Date()): boolean {
  const minute = Math.floor((((now.getTime() + 7 * 3600000) % 86400000) + 86400000) % 86400000 / 60000);
  return minute >= 9 * 60 && minute < 22 * 60 + 30;
}

/** Today's date in Vietnam (ICT, UTC+7) as YYYY-MM-DD. */
export function ictToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 10);
}

/** A booking date must be a real YYYY-MM-DD day from today (ICT) up to
 *  `maxDays` ahead. Returns an error key or ''. */
export function bookingDateError(date: string, now: Date = new Date(), maxDays = 180): '' | 'format' | 'past' | 'too_far' {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  if (!m) return 'format';
  const day = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (day.toISOString().slice(0, 10) !== date.trim()) return 'format';
  const today = ictToday(now);
  if (date.trim() < today) return 'past';
  const last = new Date(Date.parse(`${today}T00:00:00Z`) + maxDays * 86400000).toISOString().slice(0, 10);
  return date.trim() > last ? 'too_far' : '';
}
