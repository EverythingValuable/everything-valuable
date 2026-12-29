// Offers under the reserve. The item is locked while the seller decides, and they have 48 hours.
// No answer in time: the offer ends, nobody is charged, and the item goes back to the seller as unsold.
import { hourMs } from '../src/lib/timing.js';

const SITE = 'https://everythingvaluable.com';
const OFFER_HOURS = 48;

// 48 hours from now (a test item's clock runs faster)
export const offerDueBy = (item, now = Date.now()) => new Date(now + OFFER_HOURS * hourMs(item)).toISOString();
export const offerEnded = (item, now = Date.now()) => !!item.pending_offer_due_by && new Date(item.pending_offer_due_by).getTime() <= now;
export const whenET = (iso) => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET';
const money = (n) => `$${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

// What an offer leaves behind when it ends without a sale
export const CLEAR_OFFER = {
  pending_offer_amount: null, pending_offer_email: null, pending_offer_via: null, pending_offer_due_by: null,
  make_it_mine_buyer: null, make_it_mine_expires: null, make_it_mine_active: false,
};

export async function expireOffers(base44, now = Date.now()) {
  const db = base44.asServiceRole.entities;
  const send = (to, subject, body) => (to ? base44.asServiceRole.integrations.Core.SendEmail({ to, subject, body }).catch(() => {}) : null);
  let ended = 0;
  for (const item of await db.Item.filter({ status: 'pending_review' })) {
    // An offer from before this rule gets its 48 hours from now
    if (!item.pending_offer_due_by) { await db.Item.update(item.id, { pending_offer_due_by: offerDueBy(item, now) }); continue; }
    if (!offerEnded(item, now)) continue;
    // One step in the database, so an answer landing at the same moment can't be undone
    const done = await db.Item.updateIf(item.id, { ...CLEAR_OFFER, status: 'unsold', offer_expired_at: new Date(now).toISOString() },
      { where: "json_extract(data, '$.status') = 'pending_review'" });
    if (!done) continue;
    const amount = money(item.pending_offer_amount || item.highest_bid);
    await send(item.pending_offer_email || item.highest_bidder_email, `Your offer on "${item.title}" has ended`,
      `The seller didn't answer your offer of ${amount} on "${item.title}" within 48 hours, so it has ended. You haven't been charged, and you're free to bid on other items.`);
    await send(item.seller_email, `Offer ended: "${item.title}" is back with you`,
      `The 48 hours to answer the offer of ${amount} on "${item.title}" have passed, so the offer has ended and the item didn't sell. It's under Didn't sell in Results, ready to relist: ${SITE}/seller/results`);
    ended++;
  }
  return ended;
}
