const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export function isTestKey(value: string): boolean {
  return /^[123]x0{20,}[A-Z]{2}$/.test(value);
}

export type Verification = 'verified' | 'rejected' | 'unavailable';

export async function verifyTurnstile(
  token: unknown,
  secret: string | undefined,
  hostname: string | undefined,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 5000,
): Promise<Verification> {
  if (typeof token !== 'string' || !token || token.length > 2048 || /\s/.test(token)) return 'rejected';
  if (!secret?.trim() || isTestKey(secret.trim()) || !hostname || timeoutMs <= 0) return 'unavailable';

  try {
    const response = await fetchImpl(SITEVERIFY, {
      method: 'POST',
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(Math.min(5000, timeoutMs)),
      // Older Workers reject 'error'. Never follow a redirect with the secret.
      redirect: 'manual',
    });
    if (!response.ok) return 'unavailable';
    const data = await response.json() as {
      success?: unknown;
      hostname?: unknown;
      action?: unknown;
      'error-codes'?: unknown;
    } | null;
    if (typeof data?.success !== 'boolean') return 'unavailable';
    const errors = data['error-codes'];
    if (!data.success) {
      const rejected = ['missing-input-response', 'invalid-input-response', 'timeout-or-duplicate'];
      return Array.isArray(errors) && errors.length && errors.every(code => rejected.includes(code))
        ? 'rejected' : 'unavailable';
    }
    if (errors !== undefined && (!Array.isArray(errors) || errors.length)) return 'unavailable';
    if (typeof data.hostname !== 'string') return 'unavailable';
    return data.hostname === hostname && data.action === 'booking' ? 'verified' : 'rejected';
  } catch {
    return 'unavailable';
  }
}
