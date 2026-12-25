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

Cloudflare Single Redirects sends `pincho.vn` to `https://www.pincho.vn` with HTTP 307 and preserves the path and query. Keep the apex proxied. The www custom domain serves the Cloudflare Worker `pincho-vn` from the `feat/pincho-workers-staging` checkout. The Vercel settings below apply to the frozen fallback. Its proxied www CNAME is saved privately for recovery. When restoring that CNAME after a Worker cutover, first detach the www custom domain and confirm removal. A successful detach can return HTTP 204 with an empty body.

The [shared form](src/components/ReservationForm.astro) posts JSON to [`/api/booking`](src/pages/api/booking.ts). Turnstile protects this API only. Direct access to the Google Form is unchanged. A successful challenge allows a [receipt claim](src/lib/bookingRoute.ts). Only a matched row means Pincho received the request. Staff confirm availability separately.

Configure Preview and Production separately in the Pincho Vercel project. Rebuild when the public key changes.

Check the branch-specific preview settings with `vercel env list --project pincho.vn --environment preview --git-branch feat/verified-booking-receipt`. The staging widget is restricted to that branch’s stable preview alias. A new deployment is required to pick up environment changes. Keep the secret sensitive and do not export the environment to disk.

For Turnstile administration, check the Cloudflare CLI session with `cf auth whoami --json` and inspect `cf turnstile widgets list` in the account that owns the Pincho zone. Check the allowed hostnames before selecting a widget. Wrangler has a separate login. Keep CLI output private.

- Set `PUBLIC_TURNSTILE_SITE_KEY` at build time. Use a managed widget restricted to `www.pincho.vn` in production and a separate widget for an approved staging hostname.
- Set the [runtime settings](src/lib/receiptConfig.ts) on the server. Use `BOOKING_ENVIRONMENT=staging` for Preview and `BOOKING_ENVIRONMENT=production` for Production. `TURNSTILE_SECRET_KEY` must match the widget. `BOOKING_HOSTNAME` is the exact hostname without a scheme or port.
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

Before release, verify that Pincho’s Apps Script keeps a forwarded request pending after 30 minutes. Only an explicit release by the original request should allow another post while the receipt exists. Staff should check the reference in the original Google Form response against the receipt and audit within 72 hours. Processed Sheet notes omit the reference. Older receipts can be pruned, so check existing rows before retrying an old request.

Run `npm test` with Node 22.23.1 or a compatible version with native TypeScript support. For a local build without live credentials, set `BOOKING_TEST_BUILD=1` and supply a [Cloudflare test site key](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) as `PUBLIC_TURNSTILE_SITE_KEY` for `npm run build`. Never deploy this artifact. A real hostname and action check requires the staging widget and secret.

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
