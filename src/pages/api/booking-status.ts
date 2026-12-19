// The status of this browser's last booking, read only from its receipt cookie.
import type { APIRoute } from 'astro';
import { checkReceipt, RECEIPT_COOKIE } from '../../lib/bookingReceipt.ts';
import { receiptConfig } from '../../lib/receiptConfig.ts';

export const prerender = false;

export const GET: APIRoute = async ({ cookies }) =>
  Response.json(
    { outcome: await checkReceipt(receiptConfig(), cookies.get(RECEIPT_COOKIE)?.value) },
    { headers: { 'Cache-Control': 'no-store' } },
  );
