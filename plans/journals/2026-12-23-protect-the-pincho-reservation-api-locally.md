---
title: Protect the Pincho reservation API locally
date: 2026-12-23
summary: Added Turnstile to the bilingual Vercel booking flow and checked retries locally. Real staging and release approval remain outstanding.
---

# Protect the Pincho reservation API locally

## What changed

The booking route previously reached the unverified forwarding path when receipt settings were absent. The protected route now checks its configuration and verifies a fresh challenge before calling the receipt service. The shared form preserves input through verification failures.

## Verification

All 33 Node tests passed. A local Vercel build, isolated handler checks and a Chrome test with the public test widget covered the six pages, blocked scripts, keyboard retry and status recovery. No live booking was sent.

## Remaining work

Confirm the staging pair, widget and plan decisions. The adapter stays on Vercel until an authorized release has been verified and frozen. Production routing is unchanged.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
