---
title: "Protect Pincho bookings and move to Cloudflare Workers"
description: "Deploy a protected Vercel fallback, verify the same booking flow on Workers, then move traffic and retire Vercel."
status: in-progress
priority: P2
effort: 16h
branch: feat/verified-booking-receipt
tags: [infra, frontend, api]
blockedBy: []
blocks: []
created: 2026-12-23
---

# Pincho booking protection and hosting migration

Deploy a protected Vercel fallback, verify the same booking flow on Workers, then move traffic and retire Vercel.
Option A leaves one maintained host. Budget 16 engineering hours plus a 72-hour observation window.
[Proposed architecture](../reports/261223-2148-advise-pincho-workers-preview.html) · [Project instructions for reservations](../../README.md#reservations)

## Phases

| # | Deliverable | Depends on | Effort | Status |
|---|---|---|---|---|
| 1 | [Protect bookings and freeze a Vercel release](./phase-01-protect-bookings.md) | Receipt branch, Pincho keys and test destination | 8h | In progress |
| 2 | [Stage the Workers deployment](./phase-02-stage-cloudflare-workers.md) | Protected rollback release | 5h | Staging receipt verified |
| 3 | [Move traffic and retire Vercel](./phase-03-cut-over-and-retire-vercel.md) | Verified staging and documented recovery | 3h + observation | Worker live, 72-hour observation |

The [protected Vercel release](./phase-01-protect-bookings.md#production-promotion-2026-12-25) is frozen for rollback. The owner confirmed a successful production booking with one row and approved manual deployment as a solo developer. [Both Workers](./phase-02-stage-cloudflare-workers.md#manual-worker-deployment) are deployed. Only staging accepts public traffic on workers.dev.

The [Workers cutover](./phase-03-cut-over-and-retire-vercel.md#cutover-status-2026-12-25) resumed after a verified staging receipt. Cloudflare handles the apex redirect and www. The owner confirmed exactly one new row for the [matched production receipt](../../docs/changelog.md). Keep Vercel until observation and recovery checks pass.

## Scope and acceptance

- Start at `feat/verified-booking-receipt` (reviewed at `1904f90`). Reconcile any later changes before execution. Changes span the form, API, tests, adapter, lockfile, CI and README because protection must survive the host switch.
- All six Vietnamese and English forms share one protected POST. Failed verification makes zero receipt claims and zero Google posts. A successful request and its retry create exactly one matched row.
- Keep the form mapping, cookie-based status checks, page URLs, apex redirect to www and email routing. Exercise recovery before retiring the fallback.
- Only Workers remains active after sign-off. No permanent dual build, database migration, website redesign, Sente changes or changes to direct Google Form access. Turnstile covers requests through Pincho's API.
- This plan authorizes no production changes. Operational steps require deployment and account access at execution time. Keep evidence redacted and never commit secrets or guest data.

## Red Team Review

Three independent reviewers examined deployment assumptions, protection and recovery. After merging duplicate findings, 7 high and 4 medium concerns remained. The user approved the supported safeguards below. The excluded rate limit remains out of scope. Production actions still require separate authorization.

| Recommendation | Severity | Evidence and disposition |
|---|---|---|
| Isolate Form and script as a pair | High | Approved for 1–2. `pinchoBooking.ts:111` always uses the compiled destination. |
| Restrict superseded deployments promptly | High | Approved for 1. The older form in `origin/main:src/components/ReservationForm.astro:40` posts directly. |
| Validate receipt replies and sanitize diagnostics | High | Approved for 1. `bookingReceipt.ts:138–145,209` trusts upstream JSON. |
| Preserve unresolved IDs across retries | High | Approved for 1. `ReservationForm.astro:379–383` forgets IDs after an unavailable response. |
| Budget the complete request | High | Approved for 1. `astro.config.mjs:13` allows 60s while `bookingReceipt.ts:159–164` can spend 51s on polling alone. |
| Separate failed verification from uncertain forwarding | High | Approved for 1. `tests/bookingReceipt.test.ts:133` protects uncertain posts from resending. |
| Verify the production hostname after switching | High | Approved for 3. Staging cannot prove the production widget or receipt settings. |
| Separate unprivileged PR builds from release checks | Medium | Approved for 2. `package.json:10` has one build script. |
| Select a Node version supporting direct TS tests | Medium | Approved for 2. `package.json:6,13` declares an earlier minimum. |
| Identify a staff reconciliation route | Medium | Approved for 3. `booking-status.ts:11` requires the guest cookie. |
| Introduce a new status rate limit | Medium | Excluded. `bookingReceipt.ts:229–233` shows a backend call but no evidence of quota exhaustion or a safe threshold. Measure existing polling in staging. |

## Validation Log

### Session 1 — 2026-12-23

Option A was confirmed during planning. The following questions were resolved during implementation as recorded below.

1. The ak-plan review found risks around duplicate retries, staging data, old Vercel URLs and CI settings. How should I handle the proposed safeguards in the plan? Options are include the supported safeguards (recommended), let me review each finding first, or keep the original plan without review changes. Affects all phases.
2. If Turnstile is unavailable, which behavior should the plan specify for Pincho? Options are keep entered details and offer retry or hotline, with no Google post (recommended), or allow bookings through during a confirmed outage. Affects the verification policy and tests.
3. When should the protected Vercel fallback be retired after the move? Options are after 72 healthy hours and a verified booking and rollback rehearsal (recommended), after one healthy week with the same checks, or keep retirement subject to my manual sign-off. Affects phase 3.

### Implementation approval — 2026-12-23

The user approved all three recommendations and requested continuation of Phase 1. Apply the supported safeguards. When verification is unavailable, preserve guest input, offer retry or hotline, and send nothing to Google. Retire the protected fallback only after 72 consecutive healthy hours, a verified production booking, a successful rollback rehearsal and the remaining exit checks. Production deployment and DNS changes require separate authorization.

### Verification Results

Standard tier. 30 source checks passed, 0 failed and 0 unresolved. The form has six placements. Both routes read receipt settings. Only the POST calls the Google forwarder in production code. Runtime settings, access, DNS targets, rollback and live bookings remain execution checks.

### Whole-Plan Consistency Sweep

Reread the index and phases 01–03. Checked the protected fallback sequence, environment separation, token versus receipt lifetime, uncertainty after forwarding, and retirement criteria. Corrected two ambiguous timeout expectations. No conflicting phases. The implementation approval above supersedes the initial review hold.
