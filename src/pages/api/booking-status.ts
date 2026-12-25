import { getSecret } from 'astro:env/server';
// The status of this browser's booking, read only from its receipt cookie.
import type { APIRoute } from 'astro';
import { checkReceipt, RECEIPT_COOKIE } from '../../lib/bookingReceipt.ts';
import { approvedDestination, receiptConfig } from '../../lib/receiptConfig.ts';

export const prerender = false;

// `id` is the asking tab's receipt ID: another tab's newer booking answers 'none'.
export const GET: APIRoute = async ({ cookies, url }) => {
  const destination = await approvedDestination(receiptConfig(getSecret), url.hostname);
  const outcome = await checkReceipt(destination ?? {}, cookies.get(RECEIPT_COOKIE)?.value, url.searchParams.get('id') ?? '');
  console.info({ event: 'booking-status', outcome });
  return Response.json(
    { outcome },
    { headers: { 'Cache-Control': 'no-store' } },
  );
};
