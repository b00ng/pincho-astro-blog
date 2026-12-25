---
title: Hold delayed Pincho receipts on staging
date: 2026-12-24
summary: Staging version 4 prevents a delayed Google row from authorizing another forward while the receipt is retained.
---

# Hold delayed Pincho receipts on staging

## Outcome

The receipt endpoint regression test reproduced the 30-minute reclaim. The Pincho-only setting kept the original claim pending at 31 minutes and 71 hours, preserved explicit release and accepted a late match. All 22 booking script test files passed after correcting a calendar-dependent daily metrics test that also failed on the unchanged baseline. The website and Workers checkout passed 42 and 43 tests respectively.

## Release boundary

Two staging attempts rolled back after inconsistent deployment listings. The final update returned version 4 and two reads confirmed it. Its exported source passed the local replay and an anonymous network request was denied. No new booking was submitted.

The production editor and version 25 were identical. The Pincho project at booking-scripts revision `3a84ea1` matched that export. A minimal patch against that base passed the receipt suite and changed only the intended handler. Keep unrelated changes on booking-scripts main out of the production release.

## Open checks

Verify the preview UI and notification settings, finish the live token and retry exercises and obtain separate production approval. Reconcile pending requests before the 72-hour retention window ends.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
