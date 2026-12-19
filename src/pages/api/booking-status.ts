// The status of this browser's booking, read only from its receipt cookie.
import type { APIRoute } from 'astro';
import { checkReceipt, RECEIPT_COOKIE } from '../../lib/bookingReceipt.ts';
import { receiptConfig } from '../../lib/receiptConfig.ts';

export const prerender = false;

// `id` is the asking tab's receipt ID: another tab's newer booking answers 'none'.
export const GET: APIRoute = async ({ cookies, url }) =>
  Response.json(
    { outcome: await checkReceipt(receiptConfig(), cookies.get(RECEIPT_COOKIE)?.value, url.searchParams.get('id') ?? '') },
    { headers: { 'Cache-Control': 'no-store' } },
  );
