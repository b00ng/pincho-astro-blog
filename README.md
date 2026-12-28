# Astro Starter Kit: Minimal

```sh
npm create astro@latest -- --template minimal
```

> 🧑‍🚀 **Seasoned astronaut?** Delete this file. Have fun!

## 🚀 Project Structure

Inside of your Astro project, you'll see the following folders and files:

```text
/
├── public/
├── src/
│   └── pages/
│       └── index.astro
└── package.json
```

Astro looks for `.astro` or `.md` files in the `src/pages/` directory. Each page is exposed as a route based on its file name.

There's nothing special about `src/components/`, but that's where we like to put any Astro/React/Vue/Svelte/Preact components.

Any static assets, like images, can be placed in the `public/` directory.

## Reservations

The [shared form](src/components/ReservationForm.astro) posts JSON to [`/api/booking`](src/pages/api/booking.ts). Turnstile protects this API only. Direct access to the Google Form is unchanged. A successful challenge allows a [receipt claim](src/lib/bookingRoute.ts). Only a matched row means Pincho received the request. Staff confirm availability separately.

Configure staging and production separately in the Pincho Workers account. Rebuild when the public key changes.

For Turnstile administration, check the Cloudflare CLI session with `cf auth whoami --json` and inspect `cf turnstile widgets list` in the account that owns the Pincho zone. Check the allowed hostnames before selecting a widget. Wrangler has a separate login. Keep CLI output private.

- Set `PUBLIC_TURNSTILE_SITE_KEY` at build time. Use a managed widget restricted to `www.pincho.vn` in production and a separate widget for an approved staging hostname.
- Set the [runtime settings](src/lib/receiptConfig.ts) on the server. Use `BOOKING_ENVIRONMENT=staging` for staging and `BOOKING_ENVIRONMENT=production` for production. `TURNSTILE_SECRET_KEY` must match the widget. `BOOKING_HOSTNAME` is the exact hostname without a scheme or port.
- Set `BOOKING_FORM_URL` to the Google Form submission URL, `BOOKING_RECEIPT_URL` to the matching Apps Script web app URL and `BOOKING_RECEIPT_KEY` to its `RECEIPT_API_KEY` Script Property. Verify that the script watches the intended response sheet. Staging needs an isolated pair with notifications disabled. Copy the setup script’s compact `STAGING_FIELDS` JSON array to the server-only `BOOKING_STAGING_FIELDS` setting. Verify the seven distinct Google entry IDs in date, time, name, email, phone, guests and notes order. Leave this setting absent in production, which uses the [original mapping](src/lib/pinchoBooking.ts). Never put runtime settings in public variables.

After independently confirming the Form and Apps Script point at the same response sheet, pin that pair in the environment’s server-only `BOOKING_DESTINATION_SHA256`. In a trusted shell with the approved settings loaded, generate the pin once with the command below. Store it separately from the URLs. Both API routes reject a mismatched destination. Recheck the sheet before replacing a pin. Regenerating it automatically on each build would hide configuration mistakes.

```sh
(
  set -eu
  printf '%s\n%s\n%s\n%s' "$BOOKING_ENVIRONMENT" "$BOOKING_HOSTNAME" "$BOOKING_FORM_URL" "$BOOKING_RECEIPT_URL"
  if [ "$BOOKING_ENVIRONMENT" = staging ]; then
    printf '\n%s' "$BOOKING_STAGING_FIELDS"
  fi
) | sha256sum | cut -d' ' -f1
```

Invalid input returns 400. A rejected challenge returns 403 (`verification_failed`). Unavailable verification or incomplete server configuration returns 503 (`verification_unavailable`). None of these responses forwards a booking. Keep the same receipt ID and obtain a fresh challenge on retry. After a lost reply, an unavailable retry cannot rule out a previous submission. For an uncertain submission, use [the cookie-based status check](src/pages/api/booking-status.ts) or the hotline before making another request.

Closed and fully booked dates come from the **FullyBooked** tab of the booking sheet. [`/api/booking-availability`](src/pages/api/booking-availability.ts) asks the approved Apps Script for them with `action: "blackout_dates"` and keeps the answer for a minute. The form warns about these dates and turns off submission. After a successful challenge the server checks the date again and returns 409 (`date_unavailable`) before any receipt claim or Form post. If the script cannot be reached or does not know the action yet, the last known dates apply, or none, and the booking goes on. The feed is a contract with the `booking-scripts` repository: keep `tests/fixtures/closed-dates-feed.json` identical in both.

Before release, verify that Pincho’s Apps Script keeps a forwarded request pending after 30 minutes. Only an explicit release by the original request should allow another post while the receipt exists. Staff should check the reference in the original Google Form response against the receipt and audit within 72 hours. Processed Sheet notes omit the reference. Older receipts can be pruned, so check existing rows before retrying an old request.

Run `npm test` with Node 22.23.1 or a compatible version with native TypeScript support. For a local build without live credentials, set `BOOKING_TEST_BUILD=1` and supply a [Cloudflare test site key](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) as `PUBLIC_TURNSTILE_SITE_KEY` for `npm run build`. Never deploy this artifact. A real hostname and action check requires the staging widget and secret.

## Workers staging and recovery

Use Node 22.23.1 with the committed lockfile. On earlier supported Node 22 versions without default type stripping, run `node --experimental-strip-types --test tests/*.test.ts`. Keep the adapter and Vite plugin pins aligned with Astro 7.1 and the Node 22.12 minimum when updating Wrangler.

### Local verification

Run `npm ci`, `npm test` and `npm exec -- wrangler types`. With the public test inputs above and `CLOUDFLARE_ENV` unset, run `npm run build`, `npm exec -- wrangler deploy --dry-run` and `npm run preview`. Check port 4321 first and stop the preview with Ctrl+C. Preview serves the generated Worker and assets locally. Keep local bindings in ignored `.dev.vars` files. With no bindings a valid booking must return 503 and a status check must return `none`. Use only isolated data in local testing.

### Release setup

1. Verify and freeze the protected Vercel rollback release before merging the adapter switch. Record the revision and restore target privately. Keep the Vercel secrets and deployment available through the rollback window.
2. Create GitHub environments `pincho-workers-staging` and `pincho-workers-production` with required reviewers and deployment branch restrictions. Select only the `main` branch in the production environment. Apply an active [branch ruleset](https://docs.github.com/en/rest/repos/rules#get-rules-for-a-branch) requiring at least one PR approval on `main`. Restrict staging to reviewed branches as well. Protect workflow changes. Set each environment's `CLOUDFLARE_ACCOUNT_ID` and `PUBLIC_TURNSTILE_SITE_KEY` variables and a narrowly scoped `CLOUDFLARE_API_TOKEN` secret for Workers Scripts Edit on the Pincho account. Check that these names exist only in the intended environments. GitHub can fall back to repository or organization values when an entry is absent. Do not grant DNS or zone editing. Use separate widgets for the approved staging workers.dev host and production www.
3. Provision the Worker targets in [wrangler.jsonc](wrangler.jsonc) without public traffic. In each target's Cloudflare settings, configure its [required encrypted bindings](https://developers.cloudflare.com/workers/wrangler/configuration/#secrets-configuration-property) before deploying. Verify the hostname, widget pairing and destination pin independently. Wrangler validates presence, and the API checks the destination before forwarding. No receipt or widget secrets belong in GitHub builds.
4. Use **Actions → Pincho Workers → Run workflow** on the reviewed revision. Select staging first. Review the generated target and verify both languages, Siteverify, a matched isolated row, retries and recovery before approving production. The [workflow](.github/workflows/deploy.yml) rebuilds from source using [the selected Cloudflare environment](https://developers.cloudflare.com/workers/vite-plugin/reference/cloudflare-environments/). Pull request builds are disposable. Production has no public route until a separately authorized cutover.

For a manual dry run, load the target's public key and export `CLOUDFLARE_ENV=staging` or `CLOUDFLARE_ENV=production`. Run `npm run build`, `node scripts/check-worker.mjs` and `npm exec -- wrangler deploy --dry-run`. Wrangler follows Astro’s generated config. Do not pass a second environment flag to deploy.

For recovery, run `npm exec -- wrangler deployments list --name "$WORKER_NAME"` and confirm the target and previous verified version. Rehearse `npm exec -- wrangler rollback "$VERSION_ID" --name "$WORKER_NAME"` on staging. Check the active secrets, routes and booking status again. Rollback does not undo an external booking or DNS change. Retain the protected Vercel release until the approved observation and recovery checks pass.

### Production cutover and rollback

Keep Vercel serving traffic until a protected production release has been verified and frozen, staging has passed a real challenge and matched exactly one isolated row, and a previous protected Worker version has been restored successfully in rehearsal. Confirm both production releases use the same receipt service, Form, key, destination pin and `booking_receipt` cookie contract. Arrange a staffed window with a DNS operator, a booking operator and authorization for one controlled booking or a real booking window.

Before changing DNS, capture the current web records, proxy state, TLS behavior, redirect owner and protected Vercel deployment ID privately. Compare the other DNS records before and after. Confirm the protected production job deployed the reviewed version without public preview aliases. Proceed only with explicit cutover approval.

1. Move the apex redirect to [Cloudflare Single Redirects](https://developers.cloudflare.com/rules/url-forwarding/examples/redirect-root-to-www/). Match `https://pincho.vn/*`, target `https://www.pincho.vn/${1}`, select [307](https://developers.cloudflare.com/rules/url-forwarding/single-redirects/settings/) and preserve the query string. Verify the rule and move the proxied apex to an independent redirect-only DNS record before retiring Vercel.
2. In the approved window replace only the conflicting www CNAME with the [Worker custom domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) `www.pincho.vn` on `pincho-vn`. Manage this binding in Cloudflare separately from the deployment workflow. Check certificate readiness, bypass cache for both booking endpoints and purge stale booking HTML if needed.
3. With the approved production public site key in `PUBLIC_TURNSTILE_SITE_KEY`, run `node scripts/check-cutover.mjs` on Node 22.23.1. This performs GET requests only. During local preview use `node scripts/check-cutover.mjs --local` with the dummy-key build. The checks cover static pages and anonymous status. Confirm the active version in Cloudflare and verify the actual challenge separately.
4. Within 15 minutes, confirm the approved booking has one accepted response, a matching audit row and a received receipt. Check the same browser's pending status across the switch. Reconcile uncertainty before retrying. Roll back on a missing match, duplicate, verification bypass, broken TLS or booking failure. Never send a second canary to resolve uncertainty.

In **Workers & Pages → pincho-vn → Observability**, check the deployment version and [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) for `booking` and `booking-status` events. Monitor verification failures, unavailable outcomes, unexpected unverified results, unresolved checks, exceptions, CPU and request usage. The application emits fixed outcome labels, with HTTP status on submissions. Query string redaction is enabled and automatic invocation logs are disabled. Keep guest data, receipt IDs and credentials out of release notes.

For staff reconciliation, use the original Form response's final `[Ref: <ID>]` tag and the corresponding `RECEIPT_<ID>` Script Property with the authorized intake owner. Confirm a single response and audit row for the same submission. The intake script removes the tag from processed sheet notes. Verify this lookup in staging before relying on it. An unresolved claim may become reclaimable after 30 minutes. Do not assume that an absent tag or a retryable status means nothing arrived.

For a first-cutover failure, pause releases, remove the custom domain binding, restore the exact previous www record and proxy state, then restore the prior apex record before disabling its replacement redirect. Verify TLS, the 307, the protected Vercel deployment and receipt status. For later code regressions use the rehearsed Worker rollback above. Restart the observation period after recovery.

Require 72 consecutive healthy hours including staffed service, a verified production booking, a retained protected Worker version, the rollback rehearsal and no unresolved critical failures. Confirm web routing and redirects no longer depend on Vercel and mail records are intact. Only then retire Vercel domains, public aliases, automatic deployments and Vercel-only credentials. Preserve shared keys. Recheck the site, status API and logs, verify old aliases cannot accept bookings, and update this runbook. Project deletion requires separate approval.

## 🧞 Commands

All commands are run from the root of the project, from a terminal:

| Command                   | Action                                           |
| :------------------------ | :----------------------------------------------- |
| `npm install`             | Installs dependencies                            |
| `npm run dev`             | Starts local dev server at `localhost:4321`      |
| `npm run build`           | Build your production site to `./dist/`          |
| `npm run preview`         | Preview your build locally, before deploying     |
| `npm run astro ...`       | Run CLI commands like `astro add`, `astro check` |
| `npm run astro -- --help` | Get help using the Astro CLI                     |

## 👀 Want to learn more?

Feel free to check [our documentation](https://docs.astro.build) or jump into our [Discord server](https://astro.build/chat).
