// The buyer's service fee: 10% + $30 of the winning price, owed to Everything Valuable.
// One place charges it, for every way a lot can be won:
//   - the buyer confirms Make It Mine at or above the reserve
//   - the preview ends with the high bid at or above the PRI$OMETER price
//   - the PRI$OMETER meets a bid at or above the reserve
//   - the seller accepts an offer that came in under the reserve
// Buyers agreed to this when they saved a card and placed the bid. Each lot is charged once.
//
// Until Stripe is connected, the fee is recorded as "due" (status: 'awaiting_card_processing')
// and the buyer is told. Connecting Stripe means filling in chargeCard() below; nothing else changes.

export const feeFor = (price) => {
  const fee = Math.round((price * 0.10 + 30) * 100) / 100;
  return { fee, credit: Math.round(fee * 50) / 100 };
};

// Stripe goes here: charge the buyer's saved card off-session and return { ok, id } or { ok: false, error }
async function chargeCard(/* env, buyerEmail, amount, description */) {
  return { ok: false, pending: true };
}

export async function chargeBuyerFee(base44, item, { price, buyer, how }, env = {}) {
  if (!buyer || !(price > 0)) return null;
  const existing = await base44.asServiceRole.entities.FeeCharge.filter({ item_id: item.id });
  const live = existing.find((f) => f.status !== 'void');
  if (live) return live;
  const { fee, credit } = feeFor(price);
  const card = await chargeCard(env, buyer, fee, `Service fee: ${item.title}`);
  const record = await base44.asServiceRole.entities.FeeCharge.create({
    item_id: item.id, item_title: item.title, buyer_email: buyer, seller_email: item.seller_email,
    sale_price: price, amount: fee, credit_to_buyer: credit, how,
    status: card.ok ? 'charged' : card.pending ? 'awaiting_card_processing' : 'failed',
    charge_id: card.id || null, error: card.error || null,
  });
  const money = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
  await base44.asServiceRole.integrations.Core.SendEmail({
    from_name: 'Everything Valuable',
    to: buyer,
    subject: `You won "${item.title}"`,
    body: `Congratulations, you won "${item.title}" for ${money(price)}.\n\n`
      + `As agreed when you bid, your card ${card.ok ? 'was charged' : 'will be charged'} Everything Valuable's service fee of ${money(fee)} (10% + $30). `
      + `${money(credit)} of it is credited toward your purchase, so the seller will invoice you ${money(price - credit)} with their payment instructions.`,
  }).catch(() => {});
  return record;
}
