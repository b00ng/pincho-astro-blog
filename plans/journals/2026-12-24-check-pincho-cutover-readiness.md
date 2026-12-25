---
title: Check Pincho cutover readiness
date: 2026-12-24
summary: "Prepared read-only production checks, private routing recovery data and Worker outcome logs. Traffic is unchanged."
---

# Check Pincho cutover readiness

## What happened

Vercel confirmed the apex redirect. A public GET retained the path and query. All eight public booking URLs lacked the new widget, and the status API returned 404. The current deployment cannot serve as the protected fallback.

## Local preparation

The isolated Worker passed 42 tests, the build, a dry run and 17 read-only checks. The production probe submits no booking. A private routing snapshot is outside Git. The intake script strips reference tags after processing, so staff need access to original Form responses and receipt records for reconciliation.

## Next steps

Verify an isolated booking and staff lookup. Resolve the stale claim risk. Freeze the protected Vercel release, verify staging and rehearse rollback before a separately approved staffed cutover. The observation clock has not started.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
