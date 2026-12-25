---
title: Handle an unlinked staging Form
date: 2026-12-24
summary: Corrected the first destination lookup and verified the staging upload.
---

# Handle an unlinked staging Form

## Change and verification

The owner's first editor run stopped before linking the new Form. Google raised a localized exception when the script read its response destination. The staging setup now handles that specific missing-destination error in Vietnamese and English and rethrows other errors. It still refuses a different spreadsheet and checks the result of linking.

The original code reproduced the reported failure in a local regression harness. Nine destination scenarios passed after the edit. The staging source was backed up and verified against a fresh download after upload. The owner needs to rerun setupStaging to verify the real connection. No production changes were made.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
