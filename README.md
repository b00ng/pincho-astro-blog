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

`src/components/ReservationForm.astro` posts JSON to `/api/booking` (`src/pages/api/booking.ts`), the only server route besides `/api/booking-status`; every page stays prerendered and the site deploys to Vercel through `@astrojs/vercel`. The route validates the request (`src/lib/pinchoBooking.ts`) and posts the Google Form once through a verified receipt (`src/lib/bookingReceipt.ts`, identical in the Senté and Salmonoid sites). The guest sees the success card only after the booking Apps Script has matched the row; until then the page checks `/api/booking-status`, which reads only this browser's HttpOnly receipt cookie, and then shows the hotline without posting again.

Set two Vercel environment variables: `BOOKING_RECEIPT_URL` (the booking script's web app URL) and `BOOKING_RECEIPT_KEY` (the script's `RECEIPT_API_KEY` Script Property). Without them the form still posts, and the success text does not claim the request was received. `npm test` runs the booking tests.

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
