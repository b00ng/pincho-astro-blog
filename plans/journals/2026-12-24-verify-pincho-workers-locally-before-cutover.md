---
title: Verify Pincho Workers locally before cutover
date: 2026-12-24
summary: Prepared an isolated Workers checkout and branch-specific Vercel Turnstile settings. Live verification is still pending.
---

# Verify Pincho Workers locally before cutover

## What happened

The Cloudflare CLI created a managed widget for the verified Vercel preview alias. Vercel CLI confirmed four branch-level settings. The isolated Workers checkout used Astro 7.1.6 with Cloudflare adapter 14.1.7 after 14.2.0 required an unavailable prerender export. All 41 tests passed, as did the local build, dry run, route checks, and negative release checks.

## Decision

Keep the receipt branch on Vercel until a protected rollback release exists. Keep deployment manual and require protected GitHub environments. Production requires reviewed main. The Workers-only patch is in the migration plan directory.

## Next steps

Resolve the 30-minute stale claim policy and confirm an isolated Form and receipt service with notifications disabled. Verify the Vercel release before integrating Workers. Real staging and the rollback rehearsal are outstanding.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
