// Ported from base44/functions/placeBid/entry.ts — keep the two in step
import { createClientFromRequest } from '../shim.js';
import { runHours } from '../pricing.js';
import { hourMs } from '../../src/lib/timing.js';
import { openingBid } from '../permissions.js';
import { requireTerms } from '../terms.js';
import { crossesTestLine, settingsVia, testInbox } from '../testMode.js';


// Places a bid on the server so the browser never writes Bid or Item records directly.
// Checks, in order: signed in, item is open for bidding, bidder is not the seller,
// amount beats the current high bid, amount follows the seller's increment tiers,
// and (in Phases 2 and 3) amount does not exceed the displayed PRI$OMETER price.

const OPEN = ['first_bids', 'buy_now', 'prisometer'];

function livePrice(item, now) {
  const start = item.prisometer_start_price || 0;
  if (item.status !== 'prisometer' || !item.prisometer_activated_at || !runHours(item)) {
    return item.current_price || start;
  }
  const reserve = item.reserve_price || start * 0.5;
  const below = item.below_reserve_percent || 10;
  const floor = reserve * (1 - below / 100);
  const duration = runHours(item) * hourMs(item);
  const progress = Math.min((now - new Date(item.prisometer_activated_at).getTime()) / duration, 1);
  const calc = start - (start - floor) * progress;
  return Math.max(calc, floor, item.highest_bid || 0);
}

function json(body, status = 200) {
  return Response.json(body, { status });
}

export default async function handler(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return json({ error: 'Sign in to bid.' }, 401);

    const { itemId, amount: rawAmount, agreeTerms } = await req.json();
    const amount = Number(rawAmount);
    if (!itemId) return json({ error: 'itemId required' }, 400);
    if (!Number.isFinite(amount) || amount <= 0) return json({ error: 'Enter a valid bid amount.' }, 400);

    const item = await base44.asServiceRole.entities.Item.get(itemId);
    if (!item) return json({ error: 'Item not found.' }, 404);
    if (!OPEN.includes(item.status)) return json({ error: 'Bidding is closed on this item.' }, 409);
    if (item.seller_email && item.seller_email === user.email) {
      return json({ error: 'You cannot bid on your own item.' }, 403);
    }
    if (crossesTestLine(user.email, item, await testInbox(settingsVia(base44)))) {
      return json({ error: item.is_test ? 'This is a test item. Only test accounts can bid on it.' : 'Test accounts can only bid on test items.' }, 403);
    }

    const now = Date.now();
    const currentHigh = item.highest_bid || 0;
    if (amount <= currentHigh) {
      return json({ error: `Bid must be higher than the current high bid of $${currentHigh.toLocaleString('en-US')}.` }, 409);
    }
    // The first bid starts at the opening bid
    const opening = openingBid(item);
    if (!currentHigh && opening && amount < opening) {
      return json({ error: `The opening bid is $${opening.toLocaleString('en-US')}.` }, 400);
    }

    // During Make It Mine a bid of the asking price is Make It Mine: same 2-minute hold, same confirmation
    if (item.status === 'buy_now' && amount === (item.prisometer_start_price || item.current_price)) {
      return json({ error: `$${amount.toLocaleString('en-US')} is the asking price. Use Make It Mine to buy the item at that price.`, useMakeItMine: true }, 409);
    }

    // Seller's increment tiers, same rule the bid form already shows
    const [seller] = await base44.asServiceRole.entities.SellerProfile.filter({ user_email: item.seller_email });
    const tiers = seller?.bid_increment_tiers || [];
    const tier = tiers.find((t) => amount >= t.min && amount <= t.max);
    if (tier && tier.increment > 0) {
      const remainder = (amount - tier.min) % tier.increment;
      if (remainder !== 0) {
        const next = amount + (tier.increment - remainder);
        return json({ error: `Bids go up in steps of $${tier.increment}. Try $${next.toLocaleString('en-US')}.` }, 400);
      }
    }

    // Phases 2 and 3: bids stay at or below the displayed price
    if (item.status !== 'first_bids') {
      const price = item.make_it_mine_active && item.current_price ? item.current_price : livePrice(item, now);
      if (amount > price) {
        return json({ error: `Bids can't be above the current price of $${price.toLocaleString('en-US', { maximumFractionDigits: 2 })}.${item.status === 'buy_now' ? ' Use Make It Mine to buy at that price.' : ''}` }, 409);
      }
    }

    // The buyer agrees to the seller's terms of sale and EV's buying rules before their first bid on a lot
    const termsError = await requireTerms(base44, item, user, { agreed: agreeTerms === true, via: 'bid' });
    if (termsError) return json({ error: termsError, needsTerms: true }, 428);

    const bid = await base44.asServiceRole.entities.Bid.create({
      item_id: item.id,
      amount,
      phase: item.status,
      bidder_email: user.email,
      bidder_name: user.full_name || '',
      status: 'active',
    });

    // One step in the database: this bid takes the lead only if the item is still open and no bid of this
    // amount or more is already there. Two bids arriving at the same instant cannot both pass.
    const led = await base44.asServiceRole.entities.Item.updateIf(itemId, {
      highest_bid: amount,
      highest_bidder_email: user.email,
    }, {
      where: "json_extract(data, '$.status') IN ('first_bids', 'buy_now', 'prisometer') AND COALESCE(json_extract(data, '$.highest_bid'), 0) < ?",
      params: [amount],
      inc: { bid_count: 1 },
    });
    if (!led) {
      await base44.asServiceRole.entities.Bid.update(bid.id, { status: 'outbid' });
      return json({ error: 'Another bid came in first. Refresh and try again.' }, 409);
    }

    // Mark the bidders who were passed as outbid, and tell the one who just lost the lead (best effort)
    try {
      const active = await base44.asServiceRole.entities.Bid.filter({ item_id: itemId, status: 'active' });
      const passed = active.filter((b) => b.id !== bid.id && b.amount < amount).sort((x, y) => y.amount - x.amount);
      for (const b of passed) await base44.asServiceRole.entities.Bid.update(b.id, { status: 'outbid' });
      const was = passed.find((b) => b.bidder_email && b.bidder_email !== user.email);
      if (was && passed[0] === was) {
        const link = `https://everythingvaluable.com/item/${item.id}`;
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: was.bidder_email,
          kind: 'outbid',
          subject: `You've been outbid on "${item.title}"`,
          body: `Someone bid $${amount.toLocaleString('en-US')} on "${item.title}", above your bid of $${Number(was.amount || 0).toLocaleString('en-US')}.\n\nBid again on the item page: ${link}`,
        }).catch(() => {});
      }
    } catch (_) { /* not critical */ }

    return json({ success: true, bidId: bid.id, highest_bid: amount });
  } catch (error) {
    return json({ error: error.message }, 500);
  }
}
