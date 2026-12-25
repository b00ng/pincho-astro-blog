---
title: Harden Pincho booking retries before staging
date: 2026-12-24
summary: Verified the approved safeguards on the Vercel build and identified the existing receipt expiry risk.
---

# Harden Pincho booking retries before staging

## Outcome

The API validates the configured Form and script pair and accepts forwarding only on an explicit, consistent claim. A shared POST deadline limits downstream calls. The form preserves the same receipt through uncertainty, restores manual status after reload and uses the original submitted details when available.

## Verification

All 41 Node tests passed. The test-key build, generated Vercel handler and isolated Chrome checks passed. The browser checks used intercepted API responses. No booking was sent.

## Remaining gates

The deployed Pincho Apps Script v25 allows an unresolved claim to be acquired again after 30 minutes. Resolve late-retry handling before release. The approved staging hostname, widget, isolated response sheet, receipt endpoint and Vercel access remain necessary. Production is unchanged.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
