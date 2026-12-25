---
title: Prepare isolated Pincho booking fixtures
date: 2026-12-24
summary: Created separate staging Google resources and pinned their seven fields in the website contract. The editor still needs owner authorization.
---

# Prepare isolated Pincho booking fixtures

## What happened

The named Pincho clasp profile matched the corrected owner account. Google accepted the new staging Form, spreadsheet and bound scripts. The spreadsheet project received setup and receipt code. The uploaded files and scopes matched a clean read-back. The script has no mail, draft or external fetch capabilities.

## Verification

Enabling the Apps Script API allowed project access, but remote setup returned NOT_FOUND with exit code zero. No API executable is deployed. Both adapters built locally and the site tests passed. The updated staging configuration rejects missing or changed field IDs.

## Next step

The owner must run setupStaging from the bound editor. Verify the sheet destination, native notification settings, trigger and field mapping before connecting a staging web app or submitting isolated data.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
