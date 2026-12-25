---
title: Connect Pincho booking staging to the Vercel preview
date: 2026-12-24
summary: Verified the Google destination and protected preview while keeping production unchanged.
---

# Connect Pincho booking staging to the Vercel preview

## What changed

Deployed the staging receipt web app. Verified the empty Form, seven entry IDs, linked response tab, one trigger and empty audit. A temporary pairing version backed up the initial key and provisioned a separate preview credential. Restored receipt-only version 1, confirmed authenticated status and rejection without a key, then configured five sensitive branch settings.

Vercel built the isolated preview with all nine settings. The branch alias was moved from the older build to the ready preview. The original www deployment remained active. No real booking was submitted.

## Remaining checks

Vercel redirects anonymous access to sign-in. Confirm native Forms notifications and add-ons are off. Test the real widget, matched receipt, audit and retry behavior in staging before considering release.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
