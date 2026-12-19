import { createClientFromRequest } from '../shim.js';
import { retractable } from '../lotChanges.js';

// A bidder withdraws their bids on a lot whose description changed after they bid.
// Only bids placed before the change, and only within the window the change opened.
const OPEN = ['first_bids', 'buy_now', 'prisometer'];
const json = (body, status = 200) => Response.json(body, { status });

export default async function handler(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return json({ error: 'Sign in first.' }, 401);
    const { itemId } = await req.json();
    if (!itemId) return json({ error: 'itemId required' }, 400);

    const db = base44.asServiceRole.entities;
    const item = await db.Item.get(itemId);
    if (!item) return json({ error: 'Item not found.' }, 404);
    if (!OPEN.includes(item.status)) return json({ error: 'This item is no longer open, so bids can’t be withdrawn.' }, 409);
    if (item.make_it_mine_active && item.make_it_mine_buyer === user.email) {
      return json({ error: 'Finish or cancel your Make It Mine checkout first.' }, 409);
    }

    const [updates, bids] = await Promise.all([db.LotUpdate.filter({ item_id: itemId }), db.Bid.filter({ item_id: itemId })]);
    const mine = retractable(updates, bids, user.email);
    if (!mine.length) return json({ error: 'You have no bids on this item that can be withdrawn.' }, 409);

    for (const b of mine) await db.Bid.update(b.id, { status: 'retracted', retracted_at: new Date().toISOString() });

    // The high bid falls back to the best bid that's left
    const ids = new Set(mine.map((b) => b.id));
    const remaining = bids.filter((b) => !ids.has(b.id) && !['retracted', 'lost'].includes(b.status));
    const top = remaining.reduce((best, b) => (!best || b.amount > best.amount ? b : best), null);
    await db.Item.update(itemId, {
      highest_bid: top ? top.amount : 0,
      highest_bidder_email: top ? top.bidder_email : null,
      bid_count: remaining.length,
    });
    if (top && top.status !== 'active') await db.Bid.update(top.id, { status: 'active' });

    return json({ success: true, withdrawn: mine.length, highest_bid: top ? top.amount : 0 });
  } catch (error) {
    return json({ error: error.message }, 500);
  }
}
