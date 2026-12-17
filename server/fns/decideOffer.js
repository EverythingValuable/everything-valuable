// The seller's answer to an offer that came in under the reserve (status pending_review).
// accept: the lot is sold to that buyer at the offer and a draft invoice is made for the seller to send.
// decline: the lot ends unsold and the buyer is told. Only the lot's seller (or an admin) can decide.
import { createClientFromRequest } from '../shim.js';
import { chargeBuyerFee } from '../fees.js';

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
    if (!item) return json({ error: 'Lot not found.' }, 404);
    if (item.seller_email !== user.email && !['admin', 'super_admin'].includes(user.role)) return json({ error: 'Only the seller can decide.' }, 403);
    if (item.status !== 'pending_review') return json({ error: 'This lot has no offer waiting.' }, 409);

    const amount = Number(item.pending_offer_amount) || Number(item.highest_bid) || 0;
    const buyer = item.pending_offer_email || item.make_it_mine_buyer || item.highest_bidder_email || '';
    const title = item.title || 'your lot';

    if (action === 'decline') {
      await base44.asServiceRole.entities.Item.update(itemId, {
        status: 'unsold', pending_offer_amount: null, pending_offer_email: null, pending_offer_via: null,
        make_it_mine_buyer: null, make_it_mine_expires: null, make_it_mine_active: false,
      });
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
    await base44.asServiceRole.entities.Item.update(itemId, {
      status: 'sold', sold_price: amount, sold_to_email: buyer, sold_via: 'seller_accepted',
      accepted_from: item.pending_offer_via || 'bid', current_price: amount,
      pending_offer_amount: null, pending_offer_email: null, make_it_mine_active: false, make_it_mine_expires: null,
    });
    const existing = await base44.asServiceRole.entities.Invoice.filter({ item_id: itemId });
    if (!existing.some((i) => i.item_price > 0 && i.seller_email === item.seller_email)) {
      await base44.asServiceRole.entities.Invoice.create({
        item_id: itemId, item_title: item.title, buyer_email: buyer, seller_email: item.seller_email,
        item_price: amount, service_fee: f.serviceFee, fee_credit: f.feeCredit,
        purchase_method: 'seller_accepted', total_amount: f.sellerInvoiceTotal, status: 'draft',
      });
    }
    // The buyer is told, and charged the fee they agreed to when they bid
    await base44.asServiceRole.integrations.Core.SendEmail({
      to: buyer,
      subject: `The seller accepted your offer on "${title}"`,
      body: `Good news: the seller accepted your offer of $${amount.toLocaleString('en-US')} on "${title}". A separate email confirms your service fee, and the seller's invoice will follow with payment instructions.`,
    }).catch(() => {});
    await chargeBuyerFee(base44, item, { price: amount, buyer, how: 'accepted_offer' });
    return json({ success: true, status: 'sold', ...f });
  } catch (error) {
    return json({ error: error.message }, 500);
  }
}
