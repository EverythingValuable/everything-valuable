# Pricing engine fixes (December 2026)

## What changed

**Bids and Make It Mine now run on the server.** The browser used to save bids, mark items sold and create invoices itself. Two new backend functions do that now:

- `placeBid` checks that the bidder is signed in, isn't the seller, beats the current high bid and follows the seller's increment tiers. In Phases 2 and 3 it also keeps the bid at or below the displayed price. It re-reads the item before saving, so a lower bid can never overwrite a higher one.
- `makeItMine` holds the price for one buyer for 120 seconds (`lock`), completes the purchase at that held price (`confirm`), or releases the hold (`cancel`, `release`). A second buyer can't start checkout while the hold is live.

The bid form, the buyer dashboard's bid row and the price-hold countdowns call these functions instead of writing records directly.

**Fee math matches the model.** The buyer pays the 10% + $30 fee up front to EV. Half of it is credited against the price owed to the seller. Invoices created automatically now total `price − credit`, the same as the invoice builder and the PDF. They used to total `price + fee − credit`.

**No invoice before the seller says yes.** When an offer lands below the reserve, the item goes to pending review and no invoice is created. The offer amount, buyer and method are saved in three new Item fields (`pending_offer_amount`, `pending_offer_email`, `pending_offer_via`).

**Sellers can see below-reserve offers.** The seller alert only looked at items still in the PRI$OMETER phase, so offers in pending review never appeared. It now includes them, and it accepts Make It Mine offers at the right price and for the right buyer.

**No double sales from the timers.** The duplicate scheduled job "Auto-activate Prisometer on Preview Expiry" is removed. Both timer functions also re-read each item before closing it.

**The shown price keeps up in Phase 3.** The convergence check now saves the falling price, so price alerts fire and listing cards stay current.

**Removing a bid recalculates the high bid** from the bids that remain, instead of wiping them all.

**Admin fixes.** `adminUpdateUser` was called by User Management but didn't exist; it's added and logs each change. All admin-only functions now accept `super_admin` as well as `admin`.

## After deploying

1. In the Base44 dashboard, check that the workflow "Auto-activate Prisometer on Preview Expiry" is gone. If it's still there, delete it. One "Auto-Activate Prisometer" job should remain.
2. Lock down the tables now that buyers don't need to write to them: Bid and Invoice created only by the server or admins, and Item updated only by its seller or admins. Note: the product page still adds 1 to `view_count` from the browser, so move that to a small function first or it will stop counting.
3. Test on a throwaway item: bid in each phase, try a bid above the price in Phase 2, Make It Mine from two browsers at once, and let one item finish below the reserve.

## Not changed yet

- **The reserve is still sent to the browser.** The live-price formula needs it, and the falling price itself reveals it: the price declines in a straight line to 90% of the reserve, so two readings are enough to work it out. Hiding it needs a product decision first, for example letting the price fall to a floor that isn't based on the reserve.
- **Real estate bidding** (`RealEstateBidSection.jsx`) still saves bids and purchases from the browser.
- Nothing here was run against a live Base44 app. Every changed file was checked for syntax only.

## Update: running without Base44

See SETUP.md. The website now talks to its own backend on Cloudflare (`server/`). It also adds sign-in pages (`/login`, `/setup`) and the catalog import (`/seller/import`). Since the database is no longer Base44's, two items above are now handled:

- Buyers can't write to listings, bids or invoices directly. The server enforces it, not just the website.
- The reserve is no longer sent to buyers' browsers. The server sends only the floor the falling price stops at. That floor is still 90% of the reserve, so the reserve can be worked out from it; that design question remains.
