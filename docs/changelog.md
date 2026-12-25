# Pincho changelog

## 2026-12-25 · Booking protection and Cloudflare cutover

- Pincho now serves www on Cloudflare Workers. The apex domain redirects to www and preserves the path and query string.
- Website bookings use Turnstile. Guests see a receipt only after a matching Google Form row is found. Staff still confirm availability separately.
- Fixed a Worker compatibility issue that blocked verification during the first cutover. The owner confirmed exactly one new production row after the corrected release.

The [cutover journal](../plans/journals/2026-12-25-verify-the-pincho-production-cutover.md) records the rollback, verification and 72-hour observation window. Vercel remains available for recovery pending sign-off.
