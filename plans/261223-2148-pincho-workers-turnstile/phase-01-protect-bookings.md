---
phase: 1
title: "Protect bookings and freeze a Vercel release"
status: in-progress
priority: P2
effort: 8h
dependencies: []
---

# Protect bookings and freeze a Vercel release

## Goal and owners

Create the first protected rollback release before switching adapters. The observed public form posts directly to Google. The receipt branch already has a JSON API and two Node test suites.

- Modify `src/components/ReservationForm.astro`, `src/pages/api/booking.ts`, `src/lib/receiptConfig.ts` and the Reservations section of `README.md`.
- Add `src/lib/turnstile.ts`, `tests/turnstile.test.ts` and `tests/bookingRoute.test.ts`. Follow local naming and Node test conventions.
- Preserve `src/lib/pinchoBooking.ts`, `src/lib/bookingReceipt.ts` and `src/pages/api/booking-status.ts` contracts. Reference Sente's `src/components/forms/TurnstileWidget.astro` and `src/lib/forms/turnstile.ts` under `~/projects/sente-astro-blog/sente-astro-blog`. Keep the Pincho JSON route.

## Tasks and release checks

The approved outage policy preserves input and offers retry or hotline without any Google post. Apply the [approved safeguards](./plan.md#red-team-review).

- [ ] Confirm the release branch, Vercel project, current deployment, and deployed Apps Script receipt support. Arrange an isolated Form and receipt script with notifications disabled. The live Form URL is identified by `GOOGLE_FORM_URL` in `src/lib/pinchoBooking.ts`. For isolated integration runs, use a server-only destination at the forwarding boundary and verify the receipt service is paired with it. Prove it cannot reach the live form. Never accept a URL from the browser.
- [x] Create a Pincho managed widget. Bind production to the actual booking hostname `www.pincho.vn`. Use a separate widget on explicitly named staging hosts. Build with `PUBLIC_TURNSTILE_SITE_KEY`. Read `TURNSTILE_SECRET_KEY`, `BOOKING_RECEIPT_URL` and `BOOKING_RECEIPT_KEY` only on the server. Prefer [Astro getSecret](https://docs.astro.build/en/reference/modules/astro-env/#getsecret) in the server configuration module. Reject missing public configuration before publishing. Exclude test keys from production.
- [x] Verify JSON and call `parseBooking` as today. Read `cfTurnstileResponse` separately from the original body. Reject empty, non-string or oversized tokens. Call [Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) with the secret and token using a bounded fetch. Require success, expected hostname from trusted configuration and action `booking`. No receipt calls, cookies or forwarding until verified. Check receipt settings before calling `submitWithReceipt` so its unverified fallback cannot silently activate on a protected deployment.
- [x] Keep existing 400 field errors and success outcomes. Return a distinct 403 for failed challenges and 503 for unavailable verification or configuration, with stable codes and no raw provider details. Never log credentials, tokens, cookies or guest data. Render one widget near submit with action `booking` and response field `cfTurnstileResponse` so the existing FormData conversion includes it. Localize loading, expiry, rejection, retry and hotline guidance in both languages.
- [x] Keep guest input and the existing receipt ID for a retry after an uncertain response. Reset the widget after a submission attempt, expiry or new booking. Obtain a fresh token for each retry. Preserve the existing receipt lifecycle for definitive failures and successful resets. Never auto-resubmit. Status polling and manual status checks need no challenge.
- [x] Run `ak host gate -- node --test tests/turnstile.test.ts tests/bookingRoute.test.ts`, then `ak host gate -- npm test` and `ak host gate -- npm run build` with the appropriate public key. Use the existing injectable fetch pattern for deterministic boundary tests. Keep Astro virtual modules in the thin route, with the orchestration testable from Node. Exercise the real adapter and widget separately.
- [ ] Verify the matrix below on isolated Vercel staging. Publish a reviewed production build with live Pincho settings. Verify production via an authorized canary or a matched real booking. Record the known-good deployment ID, commit and restore procedure. Freeze automatic Vercel promotions before merging the adapter change, and keep the protected release and secrets usable through phase 3.

## Local execution evidence, 2026-12-23

Work started from `1904f90`. GitHub deployment records showed a successful Vercel preview at that revision and production at `ddd25f6`. Neither qualifies as the protected fallback. The local Pincho Apps Script source implements receipt claims. The follow-up below checks the deployed version.

- The focused tests and `npm test` passed on Node 22.23.1. Running with test isolation disabled reported 33 passing cases. The build failed as expected without a site key and passed in local test mode. No release artifact was published.
- All six generated pages had one widget container. In mobile Chrome, blocking the script showed localized recovery on each page. On the English booking page, the Cloudflare test widget recovered, retained input and supplied one response field. Two locally intercepted keyboard submissions reused one receipt ID after a lost reply. Manual recovery requested status only.
- The generated Vercel handler returned 400 for malformed input, 503 without settings and no status without a cookie. With isolated HTTP test doubles, it returned 403 without a token and retained a secure receipt cookie across a simulated Google 503. A different tab ID returned no status. Recovery and retry produced one simulated Form post. No live row or real widget redemption was tested.
- Independent review found a late script load could render twice after retry. The client now detaches stale handlers and checks for an existing widget. The README lists the new settings. [Cloudflare documents a propagation delay for duplicate detection](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/#token-reuse-and-network-convergence). The API rejects provider-reported duplicates. Strict simultaneous replay rejection across different receipt IDs remains unproven.

## Follow-up, 2026-12-24

GitHub identified the connected Vercel project as `pincho.vn`. A read-only check of Pincho’s versioned Apps Script deployments showed version 25. Its source includes receipt request dispatch, explicit forwarding grants, intake matching and status lookup. No staging script was identifiable by name. No production settings, scripts, records or deployments were changed.

Version 25 treated an unresolved claim as reclaimable after 30 minutes. A delayed row or failed reconciliation could therefore result in a duplicate on a late retry. The website cannot distinguish that expiry from an explicit release in the `reserved` response. The [Pincho receipt safeguard](#delayed-receipt-safeguard) reached the configured production endpoint in version 26. The 72-hour receipt retention period is separate from the fallback observation window.

The approved protections now include a server-side destination pin, a shared 50-second request deadline and a bounded browser polling window. The API validates receipt replies before forwarding. A tab retains the receipt ID through an unanswered POST and a subsequent unavailable claim. Only the ID goes into session storage.

The final local run passed all 41 Node tests, the Vercel adapter build with a test site key and the generated handler checks. The handler refused an unapproved endpoint change on both routes. Using isolated HTTP responses, the browser kept one receipt ID across a lost reply, an unavailable retry and a third successful request. A new booking used a fresh ID. Polling stopped without resubmitting. Review exposed two recovery issues that were fixed and verified in Chrome. A restored tab can now check status with Turnstile blocked, and an edited form cannot replace the original receipt summary. Without a known snapshot the summary stays hidden.

Vercel CLI confirmed the Pincho project and its branch alias. The original preview at `1904f90` required Vercel authentication. Cloudflare CLI confirmed the active zone, then created a managed widget restricted to the stable preview alias. The preview branch has `PUBLIC_TURNSTILE_SITE_KEY`, sensitive `TURNSTILE_SECRET_KEY`, `BOOKING_HOSTNAME` and `BOOKING_ENVIRONMENT`. These four settings were verified before the Google setup below. The pre-existing widget for a different Workers hostname was left alone.

### Isolated Google setup, 2026-12-24

The named `clasp --user pincho` login matches the owner's corrected address. It created a fresh staging Form and spreadsheet with separate bound projects. Only the spreadsheet project received setup and receipt code. A clean read-back matched the uploaded source and scopes. The two private project directories are under `~/.local/state/pincho-cutover/booking-staging/`. Use `receipts` for the web app. Do not deploy from the production booking repository.

The CLI returned `NOT_FOUND` from `run-function setupStaging` despite exiting zero. Google requires a [shared standard Cloud project and API executable](https://developers.google.com/apps-script/api/how-tos/execute) for remote execution. The owner ran `setupStaging` successfully in the spreadsheet's editor after fixes for unlinked Forms and optional starter questions. The staging code has no mail, external fetch, draft or staff messaging calls.

Version 1 of the staging web app is deployed. Independent checks matched the test Form to its response spreadsheet and tab, verified the seven ordered entry IDs and one submission trigger, and found no responses. A temporary, time-limited pairing version initialized a new staging-only receipt key and retained the unused original in Script Properties. The active web deployment was restored to the receipt-only version. Authenticated status returned unknown for a nonexistent reference. Anonymous status was refused.

The Vercel branch preview now has all nine settings, including the five sensitive Google and destination settings. The [staging pin](../../README.md#reservations) includes the ordered field IDs. Production retains its original fields and pin format. The Vercel build and all 42 local tests passed.

### Protected staging deployment, 2026-12-24

Vercel CLI deployed the local changes from the receipt branch based on `1904f90` to preview `dpl_HvN4GUtwbmnV4LwpGGmrpYehz3Vf`. The upload matched exactly 921 expected source, asset and build files. The build reached READY with all nine settings. The registered branch preview hostname still pointed to the older build, so it was reassigned to this preview and verified. The live www deployment stayed unchanged. This uncommitted preview is not a frozen production release.

Both language versions of the booking page and the status API redirected unauthenticated requests to Vercel sign-in. No project-wide automation access was created. Those access checks made no Google Form submission or receipt claim.

### Matched staging booking, 2026-12-24

At 22:23 ICT, the protected preview recorded one `POST /api/booking` with HTTP 200. The route requires successful Siteverify before returning 200. The only status request in the one-hour log window was an earlier unauthenticated redirect. There was no subsequent browser status poll in that window. The HTTP code alone does not identify the outcome displayed in the browser.

The owner's staging project confirmed one Form response with all seven fields, one linked response row, one audit entry for that row marked `RECEIVED` and one receipt. The original Form reference resolved to a received record whose email fingerprint matched. The sheet email matched the response and the processed notes were clean. The interval from forwarding claim to receipt completion was 2,802 ms. One intake trigger was present. No second request was submitted.

The aggregate check ran inside Google. The original editor source was backed up, restored and verified. The temporary check was removed and the existing version 1 receipt deployment remained in service. Form email collection was off. Native new-response alerts and add-ons require separate confirmation.

### Delayed receipt safeguard

Keep a forwarded Pincho request pending for staff reconciliation while the receipt is retained. Only the request that owns the original nonce can explicitly release a claim, for example after a definite refusal. Check the original Form response, receipt and audit before advising another submission. Reconcile within 72 hours. A new claim can prune older records, and a new ID cannot protect against resending the same booking.

In the separate `booking-scripts` checkout the Pincho endpoint test first reproduced `reserved` after 31 minutes. The Pincho handler now disables time-based reclaim for receipt requests. Status and repeat claims at 31 minutes and 71 hours stayed pending. A different nonce could not release the claim, the delayed response completed it, and an explicit release still permitted a retry. The shared copies and other brand entry points are unchanged.

All 22 receipt tests and all 22 booking-script test files passed. Two daily metrics checks initially failed on both the changed and unchanged code because their fixed booking date had passed at the simulated opening time. The test now uses the fixture's request and opening dates with the original assertions. The website passed 42 tests and the Workers checkout passed 43.

The isolated Apps Script web app now serves version 4 at the same URL. Two early attempts rolled back when deployment listings did not agree. With a longer verification window, two lookups confirmed version 4 and an anonymous request was refused. The exported version passed local replays of the delayed row and release scenarios. These replays used isolated state. The single browser booking above ran on version 1. No additional booking was submitted. An owner-only backup under the staging project directory preserves the original source.

**Release preparation.** The production editor export matched all ten files in web-app version 25 and the Pincho project at `booking-scripts` revision `3a84ea1`. A separate checkout of that revision passed the release comparison before and after applying the [two-line patch](./pincho-receipt-hold.patch). Only `pincho/BookingStandard.js` changed and the 22 receipt tests passed there too. Current booking-scripts main contains additional unreleased features. Do not push the whole checkout. Before an authorized production change, export again, verify the active version and diff, and follow that repository's single-project release and rollback instructions. Hold website promotion if the receipt deployment reverts.

### Production setup, 2026-12-24

The owner requested production application after the staging safeguard passed. A new managed production widget allows only `www.pincho.vn`, with no clearance grant. Vercel Production now has the public site key, sensitive Turnstile secret, hostname and environment, separate from Preview. The existing receipt key and URL are sensitive and were left unchanged. A read-only check matched the public Form submission URL to the baseline at `ddd25f6` and the receipt branch. Its seven field IDs are in the expected order and no other required entry was found.

All 15 versioned Apps Script deployments initially pointed to version 25. A fresh private backup in `~/.local/state/pincho-cutover/pincho-receipts-production/before-v25-sa9ofjl4/` contains the editor export, versioned source and deployment inventory. The ten files matched the earlier export exactly. The isolated release candidate matched the tested patch byte for byte.

A Vercel build without domain promotion matched the existing sensitive receipt URL to exactly one backed-up deployment and verified an authenticated status lookup for a nonexistent reference. It made no claim. The temporary diagnostic deployment was removed. The editor and immutable version 26 were compared to the candidate. Two inventory reads confirmed the matched deployment serves version 26 at the same URL and the other 14 remain on version 25. Anonymous status was refused. The production Form URL and destination pin were added to Vercel, completing all eight settings. The staging field map is absent.

**Receipt rollback.** Check the current source and deployment list for intervening changes. Use the private backup’s `matched.json` to identify only the receipt deployment. If rollback is needed, pause website promotion, restore that deployment to version 25 and restore the backed-up editor source using the Pincho profile. Verify all ten files and the deployment inventory. Reconcile unresolved bookings before enabling retries, as version 25 can reclaim them after 30 minutes. Preserve sheet data, properties and triggers.

**Website candidate.** Vercel deployment `dpl_ECZssPhCm2CBCywC3Q9CiH1oPrQy` reached READY with production settings and `--skip-domain`. Its build validated the production destination pin and authenticated a read-only status lookup on version 26. The first archive upload timed out before creating a deployment. The incremental upload used the same 921 verified website files plus a build-only receipt check and build configuration. The private backup holds the candidate and file manifest with digest prefix `caf0a3e0c2eb`. The source is based on `1904f90` with local changes. The commit alone cannot reproduce this candidate.

An independent local build with the production site key verified the widget and API action once on all six pages and both reservation aliases. Static output checks found no private booking endpoints or secret setting names. The candidate page and status API required Vercel authentication. The public www alias still served `dpl_5cE3mQpg7h4FcVT9ECC8Huh1J8fN` at `ddd25f6`. No production booking, website promotion, DNS change or traffic switch was performed.

### Production promotion, 2026-12-25

The owner requested production deployment and cutover. Vercel promoted the exact candidate above after the source manifest, production widget and receipt version were checked. Both the www alias and deployment state confirmed the promotion. Automatic production domain assignment is disabled to preserve this release. Keep manual promotion in place through the Workers observation window.

Browser-style GETs returned 200 on all eight booking pages with one correct production widget and API action each. The first default Python client received 403. Anonymous status returned 200 with no receipt and no-store. The apex returned 307 with path and query intact. The owner subsequently confirmed production success and exactly one response row. Independent audit matching and live challenge expiry and concurrent retry checks remain open. The previous public build lacks protection and is unsuitable for rollback.

## Shared acceptance matrix for both hosts

| Exercise | Required evidence |
|---|---|
| Vietnamese and English home, contact and book-a-table | Each of the six pages renders one responsive widget. Keyboard submission, errors, blocked script, recovery and new booking work. |
| Malformed JSON or invalid field | 400 before Siteverify or any downstream call. |
| Missing, malformed, expired, rejected, already redeemed, wrong-host or wrong-action token | 403 and zero claims, new receipt cookies or Google posts. Verify expiry and reuse with a real staging widget. |
| Missing runtime secret, failed Siteverify transport or malformed verification response | No forwarding. A retry or hotline remains available. Missing public key fails the release check. |
| Valid submission and concurrent retries with fresh tokens and one ID | One matched row. No duplicate post. Token stays out of Google fields and receipt details. A pending reply continues polling. |
| Google timeout or 5xx after forwarding, lost response, or failed status check | A row may exist. Preserve the ID, never automatically post again and recover status. Confirm at most one row. |
| Cookie and status | Check HttpOnly, Secure, SameSite=Strict and no-store. Missing cookie or different tab ID returns none. Preserve after-hours text. |

## Risks and recovery

The existing Vercel limit is 60 seconds. Three status polls plus slow Google calls and verification can exceed it. Bound the verification timeout and initial polling budget, returning the existing checking outcome with its cookie before the deadline. Simulate slow dependencies and verify a retry cannot duplicate a post. A lost response before a cookie arrives must retain the ID.

If any check fails, hold promotion and fix the release. The older direct form is unprotected. Never present it as the protected rollback target. Stop if no safe test destination or valid receipt configuration is available.

## Approved safeguards

- Make the same commit safe for both destinations. Resolve the approved environment, hostname, Form and receipt endpoint in `src/lib/receiptConfig.ts`. Pass the server-selected URL through `src/pages/api/booking.ts` to `postBookingToGoogleForm` in `src/lib/pinchoBooking.ts`. Preserve the existing injected fetch argument and Google field mapping. Reject missing or mixed pairs before any call, with no production default for staging. Cover both pairs and deliberate mismatches in `tests/pinchoBooking.test.ts` and the route tests. Verify the sandbox field IDs match, or prepare a compatible isolated form before testing.
- At `src/lib/bookingReceipt.ts`, accept only well-formed claim results with explicit boolean authorization to forward. Keep existing outcomes for legitimate replies. Replace raw upstream diagnostics with local codes. Exercise malformed replies and no forwarding in `tests/bookingReceipt.test.ts`.
- Bound the whole POST to 50 seconds, including verification, claim, release, forwarding and initial polls. Cap each call by remaining time. Stop polling early enough to return the cookie and checking response if forwarding is uncertain. Bound browser polling by elapsed time near the current one-minute intent, then offer manual status checks. Test with slow responses on both hosts.
- Preserve unresolved request state alongside the tab receipt ID across a lost reply and a subsequent unavailable claim. A later failed attempt cannot prove the original was never sent. Test a third same-ID retry with fresh verification and one matched row. Preserve current reset behavior for an isolated definitive failure and a genuinely new booking.
- Inventory prior Vercel deployment URLs and aliases once the protected release is live. Restrict obsolete versions and verify only the approved protected fallback can take bookings. This step cannot close direct access to Google Forms.
