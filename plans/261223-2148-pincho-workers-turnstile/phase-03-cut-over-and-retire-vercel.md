---
phase: 3
title: "Move traffic and retire Vercel"
status: in-progress
priority: P2
effort: 3h
dependencies: [2]
---

# Move traffic and retire Vercel

## Goal and ownership

Serve production exclusively from Workers. The release operator owns the Cloudflare zone, Worker deployment, Vercel fallback and GitHub environment. Update `README.md` with the final deployment, log and recovery routes. Keep private account exports outside Git.

## Before moving traffic

- [ ] Confirm the [staging checks](./phase-02-stage-cloudflare-workers.md#tasks-and-evidence) passed. Identify the operator who can restore web routing. Record the frozen Vercel deployment, exact previous origin targets, proxy state and current apex redirect owner. Verify that Vercel still accepts www with valid TLS and that its approved production widget will still work. Check that both releases share the same production receipt backend and cookie contract.
- [ ] Deploy the approved production build using the protected job. Verify production site key, hostname policy, runtime secrets, live Form target and receipt service. Keep production-only endpoints off public preview aliases. Check the deployment version, binding names, public build inputs and recovery path before switching. Only the live www hostname proves the production widget end to end.

## Switch and verify

- [x] Keep existing Cloudflare nameservers, mail records, verification records and unrelated routes intact. Preserve the observed 307 from `pincho.vn` to `www.pincho.vn` with path and query string. If Vercel supplies it, establish and test the equivalent [Cloudflare redirect](https://developers.cloudflare.com/rules/url-forwarding/examples/redirect-root-to-www/) first, with a proxied apex record independent of Vercel before retirement.
- [ ] Attach `www.pincho.vn` to the Worker as a [custom domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/). Identify and resolve any conflicting CNAME in the change window. Avoid wildcard routes. If certificate or binding readiness fails, restore the recorded web records immediately. Ensure cache rules bypass both API endpoints. Invalidate stale booking HTML if observed.
- [ ] Check HTTPS for apex and www with a query string, both languages, all six form placements, assets, menu redirects and blog URLs. Verify the active release in Workers logs. Confirm invalid verification creates no downstream work and a permitted booking has exactly one matched row. Check pending status, cookie continuity across the switch and receipt recovery. Use authorized canaries only, with staff coordination, or wait for a real successful request. Avoid recording guest data.
- [ ] Monitor Worker failures, Siteverify errors, CPU limits, unexpected unverified outcomes, missing or duplicate rows and redirect/TLS errors through 72 consecutive healthy hours including a staffed service period. Confirm email routing and records remain unchanged. Keep Vercel available until this period and the exit checks below are complete.

## Rollback and retirement

- [ ] On a confirmed verification bypass, duplicate post, lost receipt, broken booking path, redirect loop or TLS fault, pause releases. For a regression use a previously tested protected [Worker version](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/). For a first cutover or domain failure, remove the conflicting Worker binding, restore the recorded Vercel web targets and redirect settings, then verify TLS, forms and receipt status. A code rollback does not restore DNS or external data. Never replay Google posts. Reconcile pending IDs against existing rows before any new submission. For a common Google or Turnstile outage, preserve guest input and direct guests to the hotline. Restart observation after recovery.
- [ ] Require a known-good protected Worker version retained for future rollback, successful staging rollback rehearsal, one verified production receipt and zero unresolved critical failures. Verify no production DNS or redirect depends on Vercel. Detach Vercel domains, disable deployments and obsolete public aliases, and retire Vercel-specific credentials without revoking shared live keys. Remove temporary rollback instructions from the active runbook. Obtain separate authorization before irreversible project deletion.
- [ ] Recheck HTTPS, booking pages, receipt status and Worker monitoring after retirement. Record sanitized sign-off and update the README with the tested Workers-only path. Close only after the old deployment can no longer accept public bookings.

## Cutover status, 2026-12-25

The protected Vercel release initially served www. The private snapshot `~/.local/state/pincho-cutover/20261225T120321Z-routing.json` records its deployment and the web targets, which matched the previous snapshot. Eight other DNS records were counted. Verify a matched production receipt before treating this as a tested fallback.

The owner confirmed one successful production booking and one row, and selected manual approval as a solo developer. [Both Workers were provisioned](./phase-02-stage-cloudflare-workers.md#manual-worker-deployment). The staging rollback rehearsal passed. The staging success report had no matching Worker receipt event when checked after cutover.

Cloudflare now redirects the proxied apex to www with HTTP 307, preserving path and query. Eight unrelated records remained unchanged. The private snapshot `20261225T125045Z-routing.json` records the routing immediately before attaching www to the Worker at 19:50 ICT. Page and anonymous status checks passed. Six attempts between 19:52:26 and 19:53:38 ICT returned HTTP 503 before any receipt claim or Google Form submission. These counts do not identify unique guests.

Detached the Worker and restored the saved proxied Vercel CNAME. The detach returned an empty successful response. Parsing that as JSON interrupted the script and required separate CNAME restoration. Accept an empty 204 on future detaches and verify the binding is gone. Verified www booking and status HTTP 200 on Vercel and the independent apex redirect.

The configured Workers compatibility date predates [support for rejecting redirects with the error option](https://github.com/cloudflare/workerd/blob/main/src/workerd/io/compatibility-date.capnp). Use manual redirect handling and reject non-2xx Siteverify responses. The [corrected staging version](./phase-02-stage-cloudflare-workers.md#staging-verification-fix-2026-12-25) subsequently recorded one matched receipt.

### Corrected production deployment

At 20:15:16 ICT on 2026-12-25, www switched to Worker `e6e52c83-7246-436d-89a2-ab50bbdf9cb5` after the focused tests, full suite, production build, target validation, dry run and six encrypted binding checks passed. The saved Vercel fallback remained ready. All 18 public checks passed. All eight booking pages used the production widget and endpoint. The apex redirect preserved path and query and all eight unrelated DNS records were unchanged. The active production Worker logged a single HTTP 200 booking with outcome `received` at 20:16:24 ICT. The receipt script matched a Google Form row. The owner confirmed exactly one new production row in the response sheet. The 72-hour window runs until at least 20:16:24 ICT on 2026-12-28, subject to continuous health and coverage. Hourly read-only checks are scheduled. Keep Vercel available until sign-off.

## Readiness on 2026-12-24

**Hold the traffic switch.** The public Vercel deployment is not a protected fallback. The [cutover patch](./workers-cutover.patch) follows the [Workers staging patch](./workers-staging.patch) and is already present in the separate Workers checkout. Neither patch has been merged. [Production setup](./phase-01-protect-bookings.md#production-setup-2026-12-24) began after these baseline checks. DNS and hosting have not switched.

- Vercel confirmed both project domains and the apex redirect to www. HTTPS returned 307 with the full path and query. A GET to the same www URL returned 200. An owner-only snapshot outside Git under `~/.local/state/pincho-cutover/` contains the previous web records, Vercel deployment ID, nameservers and a fingerprint of the eight other records. Refresh this snapshot after freezing the protected Vercel release. The captured deployment is explicitly marked unprotected.
- There were no Workers matching the proposed names or Turnstile widgets explicitly listing www. The existing proxied www CNAME conflicts with a [Worker custom domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/). Move the [apex redirect](https://developers.cloudflare.com/rules/url-forwarding/examples/redirect-root-to-www/) independently before retirement. Keep the [307 status](https://developers.cloudflare.com/rules/url-forwarding/single-redirects/settings/), path and query. The Workers README describes the switch and restoration order.
- The read-only production run passed the apex redirect, menu redirects, blog listings and articles, image and PDF. It failed all eight booking pages including both reservation aliases because the widget was missing. The status endpoint returned 404. No guest request was sent.
- All 42 Node tests, the local Worker build, type generation and Wrangler dry run passed. All 17 local read-only checks passed. Local malformed JSON and missing challenge checks returned 400 and 403 with isolated bindings. Both named environments enable [query redaction](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) and disable automatic invocation logs. Outcome logging was observed locally. Verify the active Worker version and actual log delivery after deployment. Anonymous status alone cannot prove a working receipt backend.
- The [staging lookup](./phase-01-protect-bookings.md#matched-staging-booking-2026-12-24) verified that the last reference in the original Form notes identifies the matching receipt Script Property and that the response row has one audit entry. The processed sheet notes no longer contain the reference. Confirm a staff operator can repeat the lookup with their own access before cutover. Keep raw identifiers private. Verify the [delayed receipt safeguard](./phase-01-protect-bookings.md#delayed-receipt-safeguard) on the production receipt deployment before releasing.

The 72-hour observation period has not started. No canary, production deploy, DNS edit, alias removal or credential retirement occurred.

## Approved safeguards

- Before switching, identify a staff member with access to the target Google response sheet and Apps Script receipt records. Demonstrate lookup by the reference in the notes using staging data. Guest status cookies are unsuitable for staff reconciliation. Keep only sanitized counts, timestamps and deployment IDs in the release log.
- Reserve a staffed change window with an authorized test booking. Within 15 minutes of switching www, verify the widget and a single matched production row. Roll back on a failed check or missing match. Do not submit a second canary to resolve uncertainty. If a production test is not authorized, agree on a staffed real-booking verification window before moving traffic.
