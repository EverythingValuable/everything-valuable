// The buyer's service fee: 10% + $30 of the winning price, owed to Everything Valuable.
// One place charges it, for every way a lot can be won:
//   - the buyer confirms Make It Mine at or above the reserve
//   - the preview ends with the high bid at or above the PRI$OMETER price
//   - the PRI$OMETER meets a bid at or above the reserve
//   - the seller accepts an offer that came in under the reserve
// Buyers agreed to this when they saved a card and placed the bid. Each lot is charged once.
//
// If the card fails, the buyer has 48 hours to fix it. The seller is told (email and portal), and the
// item stays off the seller's invoice; anything else that buyer won goes ahead. Paid in time: the item joins
// the buyer's unsent invoice, or starts a new one. Not paid: the sale is cancelled and the item goes back
// to the seller as unsold.
//
// Until Stripe is connected, chargeCard() reports "pending" and fees are recorded as
// awaiting card processing. Connecting Stripe means filling in chargeCard(); nothing else changes.

import { addSaleToInvoice, removeSaleFromInvoices } from './invoices.js';
import { hourMs } from '../src/lib/timing.js';
import { isTestEmail, pretendCharge, settingsVia, testInbox } from './testMode.js';

export const FEE_WINDOW_MS = 48 * 3600000;
const SITE = 'https://everythingvaluable.com';

export const feeFor = (price) => {
  const fee = Math.round((price * 0.10 + 30) * 100) / 100;
  return { fee, credit: Math.round(fee * 50) / 100 };
};
const money = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const when = (ms) => new Date(ms).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET';

// Stripe goes here: charge the buyer's saved card off-session.
// Returns { ok: true, id } when charged, { ok: false, error } when declined, { pending: true } before Stripe.
let chargeCard = async (/* buyerEmail, amount, description */) => ({ ok: false, pending: true });
export function setCardCharger(fn) { chargeCard = fn; } // for Stripe, and for tests

const send = (base44, to, subject, body, pref) => (to ? base44.asServiceRole.integrations.Core.SendEmail({ from_name: 'Everything Valuable', to, subject, body, pref }).catch(() => {}) : null);

// Test buyers pay with pretend cards (server/testMode.js); everyone else through the real card processor
async function chargeFor(base44, buyer, amount, description) {
  if (isTestEmail(buyer, await testInbox(settingsVia(base44)))) {
    const [profile] = await base44.asServiceRole.entities.BuyerProfile.filter({ user_email: buyer });
    return pretendCharge(profile);
  }
  return chargeCard(buyer, amount, description);
}

// A finished sale: charge the buyer's fee, then put the item on the seller's invoice.
// If the card is declined the item waits, and retryFees() below adds it once the fee is paid.
export async function settleSale(base44, item, { price, buyer, buyerName = '', invoiceHow, feeHow }) {
  const fee = await chargeBuyerFee(base44, item, { price, buyer, buyerName, how: feeHow });
  if (fee?.status !== 'failed') await addSaleToInvoice(base44, item, { price, buyer, buyerName, how: invoiceHow });
  return fee;
}

export async function chargeBuyerFee(base44, item, { price, buyer, buyerName = '', how }) {
  if (!buyer || !(price > 0)) return null;
  const existing = await base44.asServiceRole.entities.FeeCharge.filter({ item_id: item.id });
  const live = existing.find((f) => f.status !== 'void');
  if (live) return live;
  const { fee, credit } = feeFor(price);
  const card = await chargeFor(base44, buyer, fee, `Service fee: ${item.title}`);
  const failed = !card.ok && !card.pending;
  const dueBy = failed ? Date.now() + FEE_WINDOW_MS * hourMs(item) / 3600000 : null;
  const record = await base44.asServiceRole.entities.FeeCharge.create({
    item_id: item.id, item_title: item.title, buyer_email: buyer, buyer_name: buyerName, seller_email: item.seller_email,
    sale_price: price, amount: fee, credit_to_buyer: credit, how,
    status: card.ok ? 'charged' : failed ? 'failed' : 'awaiting_card_processing',
    charge_id: card.id || null, error: card.error || null,
    due_by: dueBy ? new Date(dueBy).toISOString() : null,
  });
  await base44.asServiceRole.entities.Item.update(item.id, {
    fee_status: record.status, fee_due_by: record.due_by,
  });

  if (failed) {
    await send(base44, buyer, `Action needed: update your card for "${item.title}"`,
      `You won "${item.title}" for ${money(price)}, but your card was declined for Everything Valuable's service fee of ${money(fee)}.\n\n`
      + `Update your card by ${when(dueBy)} to keep your win: ${SITE}/buyer?view=account\n\n`
      + `If the fee isn't paid by then, the sale is cancelled and the item goes back to the seller.`);
    await send(base44, item.seller_email, `Buyer's card declined: "${item.title}"`,
      `"${item.title}" sold for ${money(price)}, but the buyer's card was declined for the service fee. They have until ${when(dueBy)} to update it.\n\n`
      + `This item stays off your invoice until then. Anything else this buyer won from you goes ahead as usual. We'll email you when the fee is paid, or if the sale is cancelled and the item comes back to you.`);
    return record;
  }
  // The one "you won" email, whichever way the lot sold
  const how_ = {
    preview_bid: `Your bid of ${money(price)} met the PRI$OMETER price during the 1stBid$ Preview, so "${item.title}" is yours.`,
    prisometer: `The PRI$OMETER came down to your bid of ${money(price)}, so "${item.title}" is yours.`,
    make_it_mine: `You bought "${item.title}" with Make It Mine for ${money(price)}.`,
    accepted_offer: `The seller accepted your offer of ${money(price)} on "${item.title}". It's yours.`,
  }[how] || `You won "${item.title}" for ${money(price)}.`;
  await send(base44, buyer, how === 'accepted_offer' ? `The seller accepted your offer on "${item.title}"` : `You won "${item.title}"`,
    `${how_}\n\n`
    + `As agreed when you bid, your card ${card.ok ? 'was charged' : 'will be charged'} Everything Valuable's service fee of ${money(fee)} (10% + $30). `
    + `${money(credit)} of it is credited toward your purchase, so the seller will invoice you ${money(price - credit)} with their payment instructions.\n\n`
    + `Your purchases: ${SITE}/buyer?view=won`);
  // A Make It Mine sale has no other email to the seller
  if (how === 'make_it_mine' && item.seller_email) {
    await send(base44, item.seller_email, `Sold with Make It Mine: "${item.title}"`,
      `"${item.title}" sold with Make It Mine for ${money(price)}. The buyer's service fee was ${card.ok ? 'charged' : 'recorded'}, and ${money(credit)} is credited on your invoice.\n\n`
      + `Your invoice draft is ready to send from Invoices in your seller workspace: ${SITE}/seller`, 'notify_sold');
  }
  return record;
}

// The buyer updated their card: try their declined fees again, while the 48 hours last
export async function retryFees(base44, buyerEmail) {
  const out = { paid: 0, still_failing: 0 };
  const now = Date.now();
  for (const f of await base44.asServiceRole.entities.FeeCharge.filter({ buyer_email: buyerEmail, status: 'failed' })) {
    if (f.due_by && new Date(f.due_by).getTime() <= now) continue;
    const card = await chargeFor(base44, buyerEmail, f.amount, `Service fee: ${f.item_title}`);
    if (!card.ok) { out.still_failing++; await base44.asServiceRole.entities.FeeCharge.update(f.id, { error: card.error || 'Declined' }); continue; }
    await base44.asServiceRole.entities.FeeCharge.update(f.id, { status: 'charged', charge_id: card.id || null, error: null, paid_at: new Date().toISOString() });
    await base44.asServiceRole.entities.Item.update(f.item_id, { fee_status: 'charged', fee_due_by: null });
    const item = await base44.asServiceRole.entities.Item.get(f.item_id);
    const inv = item?.status === 'sold' && item.sold_to_email === buyerEmail
      ? await addSaleToInvoice(base44, item, { price: f.sale_price, buyer: buyerEmail, buyerName: f.buyer_name || '', how: item.sold_via || f.how }) : null;
    await send(base44, buyerEmail, `Thanks, your fee for "${f.item_title}" is paid`,
      `Your service fee of ${money(f.amount)} went through. The seller will send their invoice for ${money(f.sale_price - f.credit_to_buyer)}.`);
    await send(base44, f.seller_email, `Fee paid: send your invoice for "${f.item_title}"`,
      `The buyer's service fee for "${f.item_title}" went through, so the item is on ${inv ? `invoice ${inv.number}` : 'your invoice'} to that buyer. Send it when you're ready: ${SITE}/seller/${inv ? `invoice/${inv.id}` : 'results'}`);
    out.paid++;
  }
  return out;
}

// 48 hours passed without a working card: cancel the sale and give the lot back to the seller
export async function expireFees(base44, now = Date.now()) {
  let cancelled = 0;
  for (const f of await base44.asServiceRole.entities.FeeCharge.filter({ status: 'failed' })) {
    if (!f.due_by || new Date(f.due_by).getTime() > now) continue;
    await base44.asServiceRole.entities.FeeCharge.update(f.id, { status: 'void', voided_at: new Date(now).toISOString() });
    const item = await base44.asServiceRole.entities.Item.get(f.item_id);
    if (item && item.status === 'sold' && item.sold_to_email === f.buyer_email) {
      await base44.asServiceRole.entities.Item.update(item.id, {
        status: 'unsold', sold_price: null, sold_to_email: null, sold_via: null,
        fee_status: 'void', fee_due_by: null,
        sale_cancelled_at: new Date(now).toISOString(), sale_cancelled_reason: 'buyer_fee_unpaid',
      });
      await removeSaleFromInvoices(base44, item.id, f.buyer_email);
    }
    await send(base44, f.seller_email, `Sale cancelled: "${f.item_title}" is back with you`,
      `The buyer didn't update their card within 48 hours, so the sale of "${f.item_title}" is cancelled. The item is back under Didn't sell in Results, ready to relist: ${SITE}/seller/results`);
    await send(base44, f.buyer_email, `Your win of "${f.item_title}" was cancelled`,
      `Your card couldn't be charged for the service fee within 48 hours, so the sale of "${f.item_title}" was cancelled.`);
    cancelled++;
  }
  return cancelled;
}
