import { getSecret } from 'astro:env/server';
import type { APIRoute } from 'astro';
import { RECEIPT_COOKIE } from '../../lib/bookingReceipt.ts';
import { handleBooking } from '../../lib/bookingRoute.ts';
import { receiptConfig } from '../../lib/receiptConfig.ts';

export const prerender = false;

export const POST: APIRoute = ({ request, cookies }) =>
  handleBooking(request, receiptConfig(getSecret), (value) => {
    cookies.set(RECEIPT_COOKIE, value, {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/',
      maxAge: 3 * 24 * 3600,
    });
  });
