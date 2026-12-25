import { GOOGLE_FORM_URL } from './pinchoBooking.ts';

export interface BookingConfig {
  environment?: string;
  hostname?: string;
  formUrl?: string;
  stagingFields?: string;
  url?: string;
  destinationHash?: string;
  key?: string;
  secret?: string;
}

export function receiptConfig(read: (name: string) => string | undefined): BookingConfig {
  const vercel = read('VERCEL_ENV');
  const environment = read('BOOKING_ENVIRONMENT')?.trim();
  if (vercel && environment !== (vercel === 'production' ? 'production' : 'staging')) return {};
  return {
    environment,
    hostname: read('BOOKING_HOSTNAME')?.trim(),
    formUrl: read('BOOKING_FORM_URL')?.trim(),
    stagingFields: read('BOOKING_STAGING_FIELDS')?.trim(),
    url: read('BOOKING_RECEIPT_URL')?.trim(),
    destinationHash: read('BOOKING_DESTINATION_SHA256')?.trim(),
    key: read('BOOKING_RECEIPT_KEY')?.trim(),
    secret: read('TURNSTILE_SECRET_KEY')?.trim(),
  };
}

// Pin the independently verified pair. URL shape alone cannot identify the sheet the script watches.
export async function approvedDestination(config: BookingConfig, requestHost: string) {
  const { environment, hostname, formUrl, url, destinationHash, key } = config;
  if (environment !== 'production' && environment !== 'staging') return;
  const live = environment === 'production';
  if (!hostname || requestHost !== hostname || (hostname === 'www.pincho.vn') !== live ||
      !formUrl || !/^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/formResponse$/.test(formUrl) ||
      (formUrl === GOOGLE_FORM_URL) !== live ||
      !url || !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url) ||
      !key?.trim() || !destinationHash) return;

  const pinned = [environment, hostname, formUrl, url];
  let fields: string[] | undefined;
  if (live) {
    if (config.stagingFields) return;
  } else {
    let ids: unknown;
    try {
      ids = JSON.parse(config.stagingFields ?? '');
    } catch {
      return;
    }
    if (!Array.isArray(ids) || ids.length !== 7 || new Set(ids).size !== 7 ||
        !ids.every(id => typeof id === 'string' && /^[1-9]\d{0,9}$/.test(id))) return;
    fields = ids;
    pinned.push(JSON.stringify(fields));
  }
  const bytes = new TextEncoder().encode(pinned.join('\n'));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') !== destinationHash) return;
  return { hostname, formUrl, url, key, fields };
}
