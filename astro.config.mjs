// @ts-check
import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';

// https://astro.build/config
export default defineConfig({
  site: 'https://pincho.vn',
  // Pages stay prerendered; only /api/booking and /api/booking-status run on
  // demand (they opt out with `prerender = false`). Booking logic lives in
  // src/lib, so a later move to Cloudflare only swaps this adapter.
  // A booking waits for the script's claim, the Google post and a few status
  // checks: give the function a minute.
  adapter: vercel({ maxDuration: 60 }),
  i18n: {
    defaultLocale: 'vi',
    locales: ['vi', 'en'],
    routing: {
      prefixDefaultLocale: false,
    },
  },
});

