// Server secrets for booking receipts. On Vercel they are project environment
// variables; omit both to post bookings unverified (src/lib/bookingReceipt.ts).
import type { ReceiptConfig } from './bookingReceipt.ts';

export function receiptConfig(): ReceiptConfig {
  return {
    url: process.env.BOOKING_RECEIPT_URL || undefined,
    key: process.env.BOOKING_RECEIPT_KEY || undefined,
  };
}
