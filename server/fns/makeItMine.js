// Ported from base44/functions/makeItMine/entry.ts — keep the two in step
import { createClientFromRequest } from '../shim.js';
import { settleSale } from '../fees.js';
import { offerDueBy, whenET } from '../offers.js';
import { runHours } from '../pricing.js';
import { hourMs } from '../../src/lib/timing.js';
import { requireTerms } from '../terms.js';
import { crossesTestLine, settingsVia, testInbox } from '../testMode.js';


// Make It Mine, run on the server.
// action "lock":    freezes the current price for one buyer while they confirm (Phase 2 or 3).
// action "confirm": completes the purchase at the locked price, only for the buyer holding the lock.
// action "cancel":  releases the buyer's own lock.
// action "release": releases any lock that has already expired (safe for any visitor to call).

const LOCK_SECONDS = 120;          // matches CONFIRM_SECONDS in BidSection.jsx
const GRACE_MS = 15000;            // allows for slow networks at the last second
const OPEN = ['buy_now', 'prisometer'];

function livePrice(item, now) {
  const start = item.prisometer_start_price || 0;
  if (item.status !== 'prisometer' || !item.prisometer_activated_at || !runHours(item)) {
    return start || item.current_price || 0;
  }
  const reserve = item.reserve_price || start * 0.5;
  const below = item.below_reserve_percent || 10;
  const floor = reserve * (1 - below / 100);
  const duration = runHours(item) * hourMs(item);
  const progress = Math.min((now - new Date(item.prisometer_activated_at).getTime()) / duration, 1);
  const calc = start - (start - floor) * progress;
  return Math.round(Math.max(calc, floor, item.highest_bid || 0) * 100) / 100;
}

function fees(price) {
  const serviceFee = Math.round((price * 0.10 + 30) * 100) / 100; // paid by the buyer up front, kept by EV
  const feeCredit = Math.round(serviceFee * 0.50 * 100) / 100;   // half is credited against the price owed to the seller
  return { serviceFee, feeCredit, sellerInvoiceTotal: Math.round((price - feeCredit) * 100) / 100 };
}

const lockExpired = (item, now) => {
  const exp = item.make_it_mine_expires ? new Date(item.make_it_mine_expires).getTime() : 0;
  return !item.make_it_mine_active || !exp || Number.isNaN(exp) || exp <= now;
};

function json(body, status = 200) {
  return Response.json(body, { status });
}

export default async function handler(req) {
  try {
    const base44 = createClientFromRequest(req);
    const { itemId, action, agreeTerms } = await req.json();
    if (!itemId || !action) return json({ error: 'itemId and action required' }, 400);

    const item = await base44.asServiceRole.entities.Item.get(itemId);
    if (!item) return json({ error: 'Item not found.' }, 404);
    const now = Date.now();

    if (action === 'release') {
      if (item.make_it_mine_active && lockExpired(item, now)) {
        await base44.asServiceRole.entities.Item.update(itemId, { make_it_mine_active: false, make_it_mine_expires: null, make_it_mine_buyer: null });
      }
      return json({ success: true });
    }

    const user = await base44.auth.me();
    if (!user) return json({ error: 'Sign in to buy.' }, 401);

    if (action === 'lock') {
      if (!OPEN.includes(item.status)) return json({ error: 'Make It Mine is not available on this item right now.' }, 409);
      if (item.seller_email === user.email) return json({ error: 'You cannot buy your own item.' }, 403);
      if (crossesTestLine(user.email, item, await testInbox(settingsVia(base44)))) return json({ error: item.is_test ? 'This is a test item. Only test accounts can buy it.' : 'Test accounts can only buy test items.' }, 403);
      if (!lockExpired(item, now) && item.make_it_mine_buyer !== user.email) {
        return json({ error: 'Another buyer is checking out this item. Try again in a moment.' }, 409);
      }
      const price = item.status === 'buy_now' ? (item.prisometer_start_price || item.current_price) : livePrice(item, now);
      const expires = new Date(now + LOCK_SECONDS * 1000).toISOString();
      // One step in the database: the hold is ours only if the item is still open and nobody else holds it right now.
      // Two buyers pressing at the same instant cannot both get it.
      const held = await base44.asServiceRole.entities.Item.updateIf(itemId, {
        make_it_mine_active: true,
        make_it_mine_buyer: user.email,
        make_it_mine_expires: expires,
        current_price: price,
      }, {
        where: "json_extract(data, '$.status') IN ('buy_now', 'prisometer') AND (COALESCE(json_extract(data, '$.make_it_mine_active'), 0) = 0 OR COALESCE(json_extract(data, '$.make_it_mine_expires'), '') <= ? OR json_extract(data, '$.make_it_mine_buyer') = ?)",
        params: [new Date(now).toISOString(), user.email],
      });
      if (!held) {
        return json({ error: 'Another buyer is checking out this item. Try again in a moment.' }, 409);
      }
      return json({ success: true, price, expires, ...fees(price) });
    }

    if (action === 'cancel') {
      if (item.make_it_mine_buyer === user.email || lockExpired(item, now)) {
        await base44.asServiceRole.entities.Item.update(itemId, { make_it_mine_active: false, make_it_mine_expires: null, make_it_mine_buyer: null });
      }
      return json({ success: true });
    }

    if (action === 'confirm') {
      if (!OPEN.includes(item.status)) return json({ error: 'This item is no longer available.' }, 409);
      const exp = item.make_it_mine_expires ? new Date(item.make_it_mine_expires).getTime() : 0;
      if (!item.make_it_mine_active || item.make_it_mine_buyer !== user.email || !exp || exp + GRACE_MS < now) {
        return json({ error: 'Your price hold has expired. Press Make It Mine again to get the current price.' }, 409);
      }
      const price = item.current_price;
      if (!price || price <= 0) return json({ error: 'No locked price found.' }, 409);
      // Make It Mine is a purchase: the buyer ticks the terms every time
      const termsError = await requireTerms(base44, item, user, { agreed: agreeTerms === true, via: 'make_it_mine', always: true });
      if (termsError) return json({ error: termsError, needsTerms: true }, 428);

      const aboveReserve = price >= (item.reserve_price || 0);
      const offerDue = offerDueBy(item, now);
      // One step in the database: the sale lands only if the item is still open and the hold is still this buyer's
      const done = await base44.asServiceRole.entities.Item.updateIf(itemId, aboveReserve ? {
        status: 'sold',
        sold_price: price,
        sold_to_email: user.email,
        sold_via: 'make_it_mine',
        make_it_mine_active: false,
        make_it_mine_expires: null,
        make_it_mine_buyer: user.email,
      } : {
        status: 'pending_review',
        pending_offer_amount: price,
        pending_offer_email: user.email,
        pending_offer_via: 'make_it_mine',
        pending_offer_due_by: offerDue,
        make_it_mine_active: false,
        make_it_mine_expires: null,
        make_it_mine_buyer: user.email,
      }, {
        where: "json_extract(data, '$.status') IN ('buy_now', 'prisometer') AND json_extract(data, '$.make_it_mine_active') = 1 AND json_extract(data, '$.make_it_mine_buyer') = ?",
        params: [user.email],
      });
      if (!done) return json({ error: 'This item is no longer available.' }, 409);

      const f = fees(price);
      // The seller's invoice is only created once the sale is final.
      // Below the reserve the seller decides first (Seller Dashboard › below-reserve offers).
      if (aboveReserve && item.seller_email) {
        await settleSale(base44, item, { price, buyer: user.email, buyerName: user.full_name || '', invoiceHow: 'make_it_mine', feeHow: 'make_it_mine' });
      }
      // Under the reserve it's an offer: the buyer waits, the seller decides on Results
      if (!aboveReserve) {
        const send = (to, subject, body, pref) => base44.asServiceRole.integrations.Core.SendEmail({ to, subject, body, pref }).catch(() => {});
        const amount = `$${Number(price).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
        await send(user.email, `Your offer on "${item.title}" is with the seller`,
          `You pressed Make It Mine on "${item.title}" at ${amount}, which is under the seller's reserve, so it goes to the seller as an offer. They have until ${whenET(offerDue)} to accept or decline. If they don't answer by then, the offer ends. Nothing is charged unless they accept.`);
        if (item.seller_email) await send(item.seller_email, `Offer below reserve, review needed: "${item.title}"`,
          `A buyer offered ${amount} on "${item.title}" with Make It Mine, under your reserve. Accept or decline it by ${whenET(offerDue)} on Results in your seller workspace: https://everythingvaluable.com/seller/results\n\nIf you don't answer by then, the offer ends and the item goes back to you unsold.`, 'notify_offer');
      }
      return json({ success: true, aboveReserve, price, ...f });
    }

    return json({ error: 'Unknown action' }, 400);
  } catch (error) {
    return json({ error: error.message }, 500);
  }
}
