---
title: Verify the first protected Pincho staging receipt
date: 2026-12-24
summary: "One verified preview request matched a single Form response, response row, audit entry and receipt."
---

# Verify the first protected Pincho staging receipt

## What happened

The protected Vercel preview logged one booking POST with HTTP 200. An aggregate check inside the isolated Google project confirmed one matched receipt in 2,802 ms from claim to completion. The original Form reference linked the receipt to the same email as the response row. Intake removed the reference from the processed notes.

## Verification

The editor source was backed up and restored, and the temporary check was removed. The version 1 receipt service stayed active. All 42 local tests passed. No additional booking was submitted and production remained unchanged.

## Next steps

Confirm the browser outcome and notification settings. Resolve the 30-minute retry policy and complete the staging matrix before freezing a protected production fallback.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
