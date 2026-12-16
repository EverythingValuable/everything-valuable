# Running Everything Valuable on Cloudflare

The website looks and works the same as before. It no longer needs Base44: the data, sign-in, bidding and sale timers run on Cloudflare.

## What you need

- A Cloudflare account (Collective Hudson already has one for timed.collectivehudson.com).
- The code in a GitHub repository Cloudflare can read.
- The **Workers Paid** plan ($5 a month). Signing in uses secure password checks that go over the free plan's time limit per request.

## Put it online (about 15 minutes, one time)

1. **Create the database.** In Cloudflare, open *Storage & Databases › D1* and click *Create database*. Name it `everything-valuable`.
2. **Create the site.** Open *Workers & Pages › Create › Pages › Connect to Git* and pick the repository.
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Click *Save and Deploy*. The first build takes a few minutes.
3. **Connect the database to the site.** In the new Pages project, open *Settings › Bindings › Add › D1 database*.
   - Variable name: `DB` (capital letters, exactly)
   - Database: `everything-valuable`
   - Save, then open *Deployments* and click *Retry deployment* on the latest one so it picks up the database.
4. **Create the two accounts.** Visit `https://<your-site>.pages.dev/setup` and choose a password for each:
   - `info@everythingvaluable.com` runs the site (super admin).
   - `info@collectivehudson.com` is the gallery account.
   The setup page works once. After that it says setup is done.
5. **Optional: photo storage.** Photos uploaded through Listing Studio are kept in the database and must be under 900 KB. For full-size uploads, create an R2 bucket and bind it to the project with the variable name `FILES`. Imported LiveAuctioneers lots don't need this: their photos are shown from the original catalog.
6. **Optional: your own address.** In the Pages project, *Custom domains* lets you use something like `demo.everythingvaluable.com`.

## Bring a catalog over

1. Sign in at `/login` as `info@collectivehudson.com`.
2. In the seller dashboard, click **Bring a Catalog Over** (or go to `/seller/import`).
3. Paste a LiveAuctioneers catalog link, for example `https://www.liveauctioneers.com/catalog/340063_1850-to-1950-a-century-of-art/`, and click **Find lots**.
   You can also drop in a spreadsheet saved as CSV, in any layout.
4. The lots that didn't sell are ticked. Untick any you don't want, and pick a category where the guess is wrong.
5. Set the prices: start price as a percentage of the low estimate, the reserve as a percentage of the start price, and how far the falling price may go below the reserve. Click *Apply to selected lots*, then change any single lot by hand.
6. Set the timing: hours for the 1stBid$™ preview, Make It Mine and the PRI$OMETER™, and whether it starts now or on a date.
7. Click **Put N up for sale**, or **Save as drafts** to finish them in Listing Studio first.

Each lot keeps its title, full description, measurements, condition report, estimates and every photo. A lot that's already listed is skipped, so importing the same sale twice is safe.

## How it differs from Base44

- **Emails aren't sent yet.** Every email the site would send (wins, outbids, invoices) is saved in an `EmailLog` table instead, so nobody gets a demo email by mistake. Connecting a mail service is a later step.
- **No AI tools or PDF invoices yet.** The listing assistant, image generation and invoice PDFs answer "not available in the demo."
- **Sale timers run with site traffic.** Phases change on the first visit after their time is up, checked at most once a minute. Nobody has to keep the site open.
- **Security is stricter than before.** Buyers can no longer change listings, bids or invoices from their browser, and the reserve price is never sent to buyers. They see only the floor the falling price stops at.
- **The data starts empty.** Listings, users and bids on Base44 aren't copied over. A copy can be imported later if you want it.
- **Some fixed images are still served from Base44** (the logo and a few page photos). They'll keep loading until those files are moved.

## Working on the code

- `src/` is the website, unchanged except for sign-in and the new import page. `src/api/evClient.js` replaces the Base44 connection.
- `server/` is the backend. `server/fns/` holds the sale functions, copied from `base44/functions/`. If you change one, change both.
- `functions/api/[[path]].js` hands every `/api` request to `server/router.js`.
- `tests/server/` covers the backend with [Bun](https://bun.sh): `npm run test:server`.
- On your own computer: `npm install`, `npm run build`, copy `wrangler.example.toml` to `wrangler.toml`, then `npm run pages:dev`.
