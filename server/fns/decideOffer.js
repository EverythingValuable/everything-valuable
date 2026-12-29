// The seller's answer to an offer that came in under the reserve (status pending_review).
// accept: the lot is sold to that buyer at the offer and a draft invoice is made for the seller to send.
// They have 48 hours; after that the offer ends by itself (server/offers.js).
// decline: the lot ends unsold and the buyer is told. Only the lot's seller (or an admin) can decide.
import { createClientFromRequest } from '../shim.js';
import { settleSale } from '../fees.js';
import { CLEAR_OFFER, offerEnded } from '../offers.js';

const json = (body, status = 200) => Response.json(body, { status });
const round = (n) => Math.round(n * 100) / 100;

export function offerFees(price) {
  const serviceFee = round(price * 0.10 + 30); // paid by the buyer up front, kept by EV
  const feeCredit = round(serviceFee * 0.5);   // half is credited against the price owed to the seller
  return { serviceFee, feeCredit, sellerInvoiceTotal: round(price - feeCredit) };
}

export default async function handler(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return json({ error: 'Sign in first.' }, 401);
    const { itemId, action } = await req.json();
    if (!itemId || !['accept', 'decline'].includes(action)) return json({ error: 'itemId and action (accept or decline) are required.' }, 400);

    const item = await base44.asServiceRole.entities.Item.get(itemId);
    if (!item) return json({ error: 'Item not found.' }, 404);
    if (item.seller_email !== user.email && !['admin', 'super_admin'].includes(user.role)) return json({ error: 'Only the seller can decide.' }, 403);
    if (item.status !== 'pending_review') return json({ error: 'This item has no offer waiting.' }, 409);
    if (offerEnded(item)) return json({ error: 'The 48 hours to answer this offer have passed, so it has ended.' }, 409);
    // One step in the database: only the first answer counts, and never one that lands after the offer ended
    const waiting = { where: "json_extract(data, '$.status') = 'pending_review'" };
    const gone = () => json({ error: 'This item has no offer waiting.' }, 409);

    const amount = Number(item.pending_offer_amount) || Number(item.highest_bid) || 0;
    const buyer = item.pending_offer_email || item.make_it_mine_buyer || item.highest_bidder_email || '';
    const title = item.title || 'your item';

    if (action === 'decline') {
      if (!await base44.asServiceRole.entities.Item.updateIf(itemId, { ...CLEAR_OFFER, status: 'unsold' }, waiting)) return gone();
      if (buyer) {
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: buyer,
          subject: `Update on your offer for "${title}"`,
          body: `Thank you for your offer on "${title}". The seller has decided not to accept it.`,
        }).catch(() => {});
      }
      return json({ success: true, status: 'unsold' });
    }

    if (!amount || !buyer) return json({ error: 'This offer is missing its amount or buyer.' }, 409);
    const f = offerFees(amount);
    const sold = await base44.asServiceRole.entities.Item.updateIf(itemId, {
      status: 'sold', sold_price: amount, sold_to_email: buyer, sold_via: 'seller_accepted',
      accepted_from: item.pending_offer_via || 'bid', current_price: amount,
      pending_offer_amount: null, pending_offer_email: null, pending_offer_due_by: null, make_it_mine_active: false, make_it_mine_expires: null,
    }, waiting);
    if (!sold) return gone();
    // The buyer is charged the fee they agreed to when they bid; that email tells them the seller accepted
    await settleSale(base44, item, { price: amount, buyer, invoiceHow: 'seller_accepted', feeHow: 'accepted_offer' });
    return json({ success: true, status: 'sold', ...f });
  } catch (error) {
    return json({ error: error.message }, 500);
  }
}
