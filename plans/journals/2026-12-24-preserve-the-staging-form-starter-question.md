---
title: Preserve the staging Form starter question
date: 2026-12-24
summary: Updated setup and entry ID extraction to skip one optional starter without deleting questions.
---

# Preserve the staging Form starter question

## What changed

The second editor run stopped at layout validation. A local reproduction showed that one optional multiple-choice starter triggers the same failure. Setup and entry ID extraction now use the same filtered item list. Ambiguous layouts report only question types. The actual remote question layout remains unconfirmed.

## Verification

Backed up the staging script, passed eleven local layout cases and nine destination cases, then verified the uploaded source and scopes by reading them back. A fresh editor run is needed to confirm the real Form links correctly.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
