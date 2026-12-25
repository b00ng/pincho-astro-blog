---
phase: 2
title: "Stage the Workers deployment"
status: in-progress
priority: P2
effort: 5h
dependencies: [1]
---

# Stage the Workers deployment

## Goal and files

Replace the adapter in the development branch after the protected Vercel release is frozen. Serve prerendered pages with Workers Static Assets and run the two API routes on demand. No production hostname is attached during staging.

Modify `astro.config.mjs`, `package.json`, `package-lock.json`, `.gitignore` and `README.md`. Create `wrangler.jsonc` and `.github/workflows/deploy.yml`. Check `src/lib/receiptConfig.ts` in both runtimes. Use Sente's Astro configuration and workflow as references only. Consult the [Astro Cloudflare adapter](https://docs.astro.build/en/guides/integrations-guide/cloudflare/) and [asset routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/).

## Tasks and evidence

- [ ] Verify the intended Cloudflare account, zone access, Workers plan and unused names `pincho-vn-staging` and `pincho-vn`. Confirm the real DNS targets, proxy states, redirects and existing Worker routes in the dashboard. Public DNS masks origin records. Capture the pre-change settings securely. Leave production untouched.
- [x] Select compatible Astro 7, Cloudflare adapter and Wrangler versions from the installed dependency constraints. Under `ak host gate --`, use npm to replace `@astrojs/vercel`, add Wrangler as a development dependency and update the lockfile. Retain the supported Node version, i18n and static output. Replace the Vercel duration setting and comments. Keep both API routes at `prerender = false`. Use the adapter's standard entry and generated asset configuration. Confirm required compatibility flags and any generated session binding against the selected versions. Never reuse Sente's resource IDs or custom redirect worker.
- [ ] Configure explicit staging and production targets with independent secrets, approved hostnames, widget keys, and receipt and form destinations. Use the same trusted host setting for the Siteverify check on both adapters. Validate the public build inputs before publishing. Check private bindings in the target environment before accepting traffic. Ignore `.wrangler/`, `.dev.vars*` and local runtime artifacts. Keep `.vercel/` ignored. Document environment ownership, local preview, test, deploy and restore commands without values.
- [ ] Add GitHub Actions for clean installs, tests and builds. Pull requests get no deployment credentials or production side effects. Use environment-scoped variables, a narrowly scoped deployment token, serialized deployments and explicit target selection. Use a protected production job from reviewed main only. First deploy to staging manually. Fail on absent required configuration. Avoid silent deploy skips, Sente widget defaults and passing runtime secrets into browser builds.
- [x] Run `ak host gate -- npm ci`, `ak host gate -- npm test`, `ak host gate -- npm run build` and a Wrangler dry run against the generated deployment configuration. Check asset count, largest built file, bundle, bindings, target and exposed browser assets. Preview with the Workers runtime on port 4321 after checking for an existing process, track its PID and stop it after checks. Verify redirects and both API routes work without a static fallback intercepting them.
- [ ] Deploy the staging target on a dedicated approved hostname. Run the [shared acceptance matrix](./phase-01-protect-bookings.md#shared-acceptance-matrix-for-both-hosts) with isolated data and real Siteverify. Check Apps Script redirects, response latency, CPU and request usage including polls against [account limits](https://developers.cloudflare.com/workers/platform/limits/). Test both languages, menu PDFs and images, blog pages, 404s, and the brunch and drinks redirects. Compare with the captured Vercel behavior.
- [ ] Record the approved commit, staging deployment ID, sanitized results and account capacity. Rehearse restoring a previous protected Worker version on staging. Validate the production job builds from the same reviewed source with production configuration and no staging overrides.

## Local preparation

The separate `feat/pincho-workers-staging` checkout started at `1904f90` with the pending protection changes copied from the receipt branch. Reconcile the final protected revision before integration. The receipt branch still builds for Vercel.

On 2026-12-24, authenticated Cloudflare checks found Workers Paid, a registered workers.dev subdomain, neither proposed Worker name in use, no Worker routes or custom domains for this zone, no zone redirect ruleset and no Page Rules. The apex A and www CNAME are proxied. The latter targets Vercel. A public HEAD to the apex returned 307 to www. Capture the exact rollback targets privately and recheck account rules and redirects before any change.

GitHub reported unprotected main and no protection rules on the existing Preview and Production environments. Dedicated protected Workers environments, a reviewed source revision, a staging widget and isolated receipt bindings are still needed. No Worker was published, and no domain, billing or repository protection settings were changed.

The [Workers-only patch](./workers-staging.patch) was checked against the current local receipt tree in both directions. After freezing the protected Vercel revision, recheck that the patch applies to that revision and review any differences. No branch was committed or pushed.

- The first build with adapter 14.2.0 failed on the missing Astro export `beginContentEntryCollection`. The clean install with Astro 7.1.6, adapter 14.1.7, Vite plugin 1.72.2 and Wrangler 4.171.0 passed on Node 22.23.1. All 41 tests and Wrangler type generation and verification passed.
- The local build and Wrangler dry run found 1,737 assets, largest 3,890,563 bytes. The Worker measured 682.47 KiB, 174.17 KiB gzipped. Only ASSETS was bound locally. No session KV was generated. Browser files had no matches for the checked server setting names, Apps Script endpoints or Form submission path.
- Local preview served one widget on each named form page and both reservation aliases. Language variants, blog listings and article links, seven PDFs, an image, 404 and the brunch and drinks HTML redirects passed. The APIs returned no-store JSON with 400 for malformed input, 503 without configuration, 403 for a missing challenge with isolated local bindings and 200 with no receipt for a status check. Both previews stopped and released port 4321.
- The staging build rejected a test key even with the local override. Production rejected a missing key. Both generated configurations passed the name, routing, environment and required binding checks. No live-key release build was promoted. The workflow YAML and shell steps parsed locally. GitHub execution, deployed settings, billing usage and rollback rehearsal remain unverified.
- Review prompted an explicit main-only production environment check and an active rule requiring PR approval. No Cloudflare or Turnstile repository variable or secret names were found. Verify target-specific credentials at setup.

### Staging field mapping follow-up

The [isolated setup](./phase-01-protect-bookings.md#isolated-google-setup-2026-12-24) produces seven server-only entry IDs. Workers staging requires `BOOKING_STAGING_FIELDS` in addition to the six common bindings. Production rejects a staging map. The updated checkout passed 43 tests, the build, Wrangler types and dry run, the 17 local read-only checks and the missing-challenge check with isolated bindings. Both patches apply in sequence to the current receipt checkout. The Vercel staging service now has a verified Google pairing. Worker deployment and live end-to-end booking checks remain pending.

## Manual Worker deployment

On 2026-12-25 the owner approved manual releases as a solo developer. The existing GitHub workflow remains gated and was not used. The signed-in Cloudflare and Wrangler CLIs matched the account. Both receipt keys passed status-only checks for their separate projects. Both builds passed tests, target validation and dry run. Wrangler deployed the generated artifacts with a private temporary JSON secrets file per target. The temporary files and both local receipt key copies were removed after checking all encrypted binding names.

- [Staging booking page](https://pincho-vn-staging.social-content-management.workers.dev/book-a-table/) runs version `e7d9938b-99b1-45f1-be48-c22443a90093` with seven encrypted bindings. All eight booking pages served the dedicated widget and API action. Anonymous status returned none with no-store. Malformed JSON returned 400 without a cookie.
- Production version `891b03c1-09e5-45b5-bbe2-625ddbdc68d2` has six encrypted bindings. Its workers.dev endpoint is disabled and no production custom domain was attached. The public site remains on the frozen Vercel deployment.
- Rehearsed rollback from staging version `873b7202-874d-44c0-9825-2abbb37b4290` to the initial version. Anonymous status and malformed request checks passed. No matched staging booking was visible in Worker logs. Verify the corrected release with a real challenge, one isolated row, receipt, audit and retry checks before moving www again.

### Staging verification fix, 2026-12-25

Local Wrangler reproduced the exception when constructing a request with the old redirect mode at compatibility date 2026-12-01. Manual mode succeeded. Focused tests, the Workers suite, staging build, target validation and dry run passed. Published staging version `abbfdfc1-a992-4211-a92c-3bd390e8b42a` with all seven encrypted bindings. The booking page served the widget and anonymous status returned none with no-store. The production Worker remains detached and unchanged. At 20:12:05 ICT the corrected staging version logged one successful booking with outcome `received`. The owner reported completing the single-row check. The full test suite covered lost replies and retries without sending another live submission.

## Risks and recovery

If adapter-specific imports break Node tests, isolate environment reads in the server module. Keep the booking JSON, verification, Google mapping and receipt contract unchanged. If a staging check fails, correct the branch or revert the adapter change while Vercel serves traffic. Resolve any quota, unexpected resource provisioning or paid-plan change before cutover. Never respond to a failed staging check by disabling Turnstile.

## Approved safeguards

- Pin CI and local verification to a supported Node release with [native TypeScript test support](https://nodejs.org/api/typescript.html), such as Node 22.23.1 if compatible with the selected tools. Node 22.12 needs an explicit type-stripping flag. Document that invocation for older supported Node 22 releases. Do not silently change the declared minimum.
- Give unprivileged pull requests a [Cloudflare test site key](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) only. Build without runtime secrets and never promote that artifact. Rebuild the reviewed commit for staging and production with distinct public inputs. Verify no deploy is possible from an untrusted PR. Confirm that a missing live key blocks publishing and a missing or mismatched server destination blocks submission.
