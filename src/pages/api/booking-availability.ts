import { getSecret } from 'astro:env/server';
// The closed and fully booked dates, for the booking form. Dates only.
import type { APIRoute } from 'astro';
import { handleAvailability } from '../../lib/bookingRoute.ts';
import { receiptConfig } from '../../lib/receiptConfig.ts';

export const prerender = false;

export const GET: APIRoute = ({ url }) => handleAvailability(url, receiptConfig(getSecret));
