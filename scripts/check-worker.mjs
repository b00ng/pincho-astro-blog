import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import assert from 'node:assert/strict';

// Wrangler follows this redirect after Astro builds. Check the artifact it will publish.
const target = process.env.CLOUDFLARE_ENV;
const names = { staging: 'pincho-vn-staging', production: 'pincho-vn' };
assert.ok(Object.hasOwn(names, target), 'Select staging or production at build time');
const redirect = '.wrangler/deploy/config.json';
const { configPath } = JSON.parse(readFileSync(redirect, 'utf8'));
const config = JSON.parse(readFileSync(resolve(dirname(redirect), configPath), 'utf8'));
assert.equal(config.name, names[target]);
assert.equal(config.vars?.BOOKING_ENVIRONMENT, target);
assert.equal(config.workers_dev, target === 'staging');
assert.equal(config.preview_urls, false);
assert.ok(!config.route && !config.routes?.length, 'No domain attachment during staging');
assert.equal(config.observability?.redact_query_string, true);
assert.equal(config.observability?.logs?.enabled, true);
assert.equal(config.observability?.logs?.invocation_logs, false);
assert.equal(config.assets?.binding, 'ASSETS');
assert.ok(config.assets.run_worker_first?.includes('/api/*'));
assert.equal(config.secrets?.required?.includes('BOOKING_STAGING_FIELDS'), target === 'staging');
for (const name of [
  'BOOKING_HOSTNAME', 'BOOKING_FORM_URL', 'BOOKING_RECEIPT_URL',
  'BOOKING_RECEIPT_KEY', 'BOOKING_DESTINATION_SHA256', 'TURNSTILE_SECRET_KEY',
]) {
  assert.ok(config.secrets?.required?.includes(name), `Missing required secret declaration: ${name}`);
}
