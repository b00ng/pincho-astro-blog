/**
 * Verified booking receipts. The same file ships in the SENTE, PINCHO and
 * Salmonoid websites; keep the copies identical.
 *
 * A guest sees "received" only after the restaurant's booking script has
 * matched their Google Form row. The browser makes one receipt ID per form
 * fill and resends it on every retry. The server:
 *   1. claims the ID with the booking script (only the first claim may post
 *      the form; a retry gets the current status instead);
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

export async function receiptFingerprint(email: string): Promise<string> {
  const data = new TextEncoder().encode(email.trim().toLowerCase());
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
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

interface ScriptAnswer {
  ok: boolean;
  status?: string;
  forward?: boolean;
  error?: string;
}

async function askScript(cfg: ReceiptConfig, action: string, id: string, fp: string): Promise<ScriptAnswer> {
  try {
    const res = await (cfg.fetchImpl ?? fetch)(`${cfg.url}${cfg.url!.includes('?') ? '&' : '?'}receipt=1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: cfg.key, action, id, fp }),
      redirect: 'follow',
      signal: AbortSignal.timeout(cfg.timeoutMs ?? 10000),
    });
    if (!res.ok) return { ok: false, error: `http_${res.status}` };
    return (await res.json()) as ScriptAnswer;
  } catch {
    return { ok: false, error: 'network' };
  }
}

function outcomeOf(status: string | undefined): ReceiptOutcome {
  if (status === 'received') return 'received';
  if (status === 'not_accepted' || status === 'mismatch') return 'not_accepted';
  if (status === 'conflict') return 'conflict';
  return 'checking';
}

async function pollStatus(cfg: ReceiptConfig, id: string, fp: string): Promise<ReceiptOutcome> {
  const sleep = cfg.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  for (let i = 0; i < (cfg.polls ?? 3); i++) {
    await sleep(cfg.pollMs ?? 2000);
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
  const cookie = formatReceiptCookie(id, fp);
  const claim = await askScript(cfg, 'claim', id, fp);
  if (!claim.ok) return { outcome: 'unavailable', forwarded: false };
  if (!claim.forward) {
    const outcome = outcomeOf(claim.status);
    if (outcome === 'conflict') return { outcome, forwarded: false };
    return { outcome: outcome === 'checking' ? await pollStatus(cfg, id, fp) : outcome, cookie, forwarded: false };
  }
  const result = await opts.forward(tagNotes(opts.notes, id));
  if (result === 'failed') {
    await askScript(cfg, 'release', id, fp);
    return { outcome: 'failed', cookie, forwarded: false };
  }
  return { outcome: await pollStatus(cfg, id, fp), cookie, forwarded: true };
}

/** The status of the session's own submission, read from its cookie. */
export async function checkReceipt(cfg: ReceiptConfig, cookieValue: string | undefined): Promise<ReceiptOutcome | 'none'> {
  const parsed = parseReceiptCookie(cookieValue);
  if (!parsed || !cfg.url || !cfg.key) return 'none';
  const answer = await askScript(cfg, 'status', parsed.id, parsed.fp);
  if (!answer.ok) return 'checking';
  const outcome = outcomeOf(answer.status);
  return answer.status === 'unknown' ? 'none' : outcome;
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
