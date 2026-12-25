---
title: Verify the Pincho production cutover
date: 2026-12-25
summary: Cloudflare served the booking and the owner confirmed exactly one new production row.
---

# Verify the Pincho production cutover

## Outcome

The corrected Worker logged one matched production receipt at 20:16:24 ICT on December 25. The owner independently confirmed exactly one new row in the production sheet.

## What changed

The [first cutover](./2026-12-25-rolled-back-pincho-www-after-worker-verification-failures.md) exposed a gap in the page checks. The configured Workers runtime rejected the Siteverify request before sending it. Manual redirect handling kept the secret from following redirects and rejected non-success responses. Local Wrangler reproduced the failure and accepted the fix.

The corrected staging Worker logged a matched receipt at 20:12:05 ICT. Production switched at 20:15:16 ICT. All 18 public checks passed. For future switches, correlate a successful receipt with the deployed version and the destination sheet.

## Follow-up

Hourly checks are scheduled through December 28 at 20:20 ICT. Review coverage and the [retirement criteria](../261223-2148-pincho-workers-turnstile/phase-03-cut-over-and-retire-vercel.md#rollback-and-retirement) before releasing the Vercel fallback.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
