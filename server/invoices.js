// Seller invoices. Everything Valuable only collects its service fee; the buyer pays the seller for
// the item, from an invoice that comes from the seller (their name, their payment link, their terms).
//
// - Every sale lands on an invoice automatically, once the buyer's service fee goes through. Sales to the same buyer combine onto one unsent
//   draft, so a buyer who wins three lots gets one invoice.
// - Sale prices and the fee credit are locked. The seller adds extras (shipping, crating, a discount),
//   sales tax, a payment link, instructions, a due date, a note and how the item gets to the buyer.
// - Buyers never see drafts. Sending freezes the seller's and buyer's details onto the invoice.
// - The buyer can say they've sent payment; the seller confirms, or marks it paid at any time.

import { feeFor } from './fees.js';

import { r2, linesOf, invoiceHasItem, invoiceTotals, INVOICE_OPEN, DELIVERY, INVOICE_SELLER_FIELDS } from '../src/lib/invoiceMath.js';

export { linesOf, invoiceHasItem, invoiceTotals, INVOICE_OPEN, DELIVERY, INVOICE_SELLER_FIELDS };

// Checks a seller's change to an invoice. Returns an error, or null.
export function invoicePatchError(cur, patch) {
  const keys = Object.keys(patch || {});
  const bad = keys.filter((k) => !INVOICE_SELLER_FIELDS.includes(k));
  if (bad.length) return bad.some((k) => ['items', 'item_price', 'fee_credit', 'service_fee', 'total_amount'].includes(k))
    ? 'Sale prices and the fee credit are locked.'
    : 'Use the buttons on the invoice to send it or mark it paid.';
  if (!INVOICE_OPEN.includes(cur.status)) return 'This invoice is closed and can no longer be changed.';
  if (patch.payment_link && !/^https:\/\/[^\s]+$/i.test(String(patch.payment_link))) return 'The payment link has to start with https://';
  if (patch.delivery && !DELIVERY.includes(patch.delivery)) return 'Pick how the item gets to the buyer.';
  if (patch.extras && (!Array.isArray(patch.extras) || patch.extras.length > 12)) return 'Up to 12 extra lines.';
  if (patch.due_days !== undefined && ![0, 3, 7, 14, 30].includes(Number(patch.due_days))) return 'Pick when payment is due.';
  return null;
}

const initials = (name) => String(name || '').split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 3).toUpperCase();

async function profileOf(base44, email) {
  const [p] = await base44.asServiceRole.entities.SellerProfile.filter({ user_email: email });
  return p || null;
}

// Per-seller numbers: CH-0001, CH-0002 ...
async function nextNumber(base44, profile) {
  const prefix = String(profile?.invoice_prefix || initials(profile?.display_name) || 'EV').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'EV';
  const seq = (Number(profile?.invoice_seq) || 0) + 1;
  if (profile?.id) await base44.asServiceRole.entities.SellerProfile.update(profile.id, { invoice_seq: seq });
  return `${prefix}-${String(seq).padStart(4, '0')}`;
}

// Put a finished sale on the seller's invoice to that buyer. Called by every way a lot can sell.
export async function addSaleToInvoice(base44, item, { price, buyer, buyerName = '', how }) {
  if (!item?.seller_email || !buyer || !(price > 0)) return null;
  const db = base44.asServiceRole.entities;
  const mine = (await db.Invoice.filter({ seller_email: item.seller_email, buyer_email: buyer }))
    .filter((i) => i.status !== 'cancelled');
  const already = mine.find((i) => invoiceHasItem(i, item.id));
  if (already) return already;

  const { fee, credit } = feeFor(price);
  const line = {
    item_id: item.id, ev_id: item.ev_id || '', title: item.title || '', image: item.images?.[0] || '',
    price: r2(price), service_fee: fee, fee_credit: credit, how, sold_at: new Date().toISOString(),
  };
  const draft = mine.find((i) => i.status === 'draft');
  if (draft) {
    const next = { ...draft, items: [...linesOf(draft), line] };
    return db.Invoice.update(draft.id, { ...invoiceTotals(next), buyer_name: draft.buyer_name || buyerName });
  }
  const profile = await profileOf(base44, item.seller_email);
  const fresh = {
    number: await nextNumber(base44, profile),
    seller_email: item.seller_email,
    buyer_email: buyer,
    buyer_name: buyerName,
    items: [line],
    extras: [],
    tax_rate: Number(profile?.default_tax_rate) || 0,
    due_days: [0, 3, 7, 14, 30].includes(Number(profile?.default_due_days)) ? Number(profile.default_due_days) : 7,
    payment_link: profile?.payment_link || '',
    payment_instructions: profile?.payment_instructions || '',
    delivery: profile?.seller_ships ? 'seller_ships' : 'shippers',
    purchase_method: how,
    status: 'draft',
  };
  return db.Invoice.create({ ...fresh, ...invoiceTotals(fresh) });
}

// A sale was cancelled: take it off the buyer's invoice (and cancel the invoice if nothing is left)
export async function removeSaleFromInvoices(base44, itemId, buyer) {
  const db = base44.asServiceRole.entities;
  for (const inv of await db.Invoice.filter({ buyer_email: buyer })) {
    if (inv.status === 'cancelled' || !invoiceHasItem(inv, itemId)) continue;
    const items = linesOf(inv).filter((l) => l.item_id !== itemId);
    if (!items.length) await db.Invoice.update(inv.id, { status: 'cancelled', cancelled_at: new Date().toISOString() });
    else await db.Invoice.update(inv.id, invoiceTotals({ ...inv, items }));
  }
}

// The seller's and buyer's details as they stand when the invoice is sent
export async function freezeDetails(base44, inv) {
  const profile = await profileOf(base44, inv.seller_email);
  const [buyer] = await base44.asServiceRole.entities.BuyerProfile.filter({ user_email: inv.buyer_email });
  const p = profile || {};
  return {
    seller: {
      name: p.display_name || inv.seller_email, logo_url: p.logo_url || '', email: p.contact_email || inv.seller_email,
      phone: p.phone || '', website: p.website || '', address_line1: p.address_line1 || '', city: p.city || '', state: p.state || '', zip: p.zip || '',
    },
    shipping: {
      pickup_available: p.pickup_available !== false, pickup_details: p.pickup_details || '', seller_ships: !!p.seller_ships,
      shippers: (p.shippers || []).filter((s) => s?.name), shipping_info: p.shipping_info || '',
    },
    terms: p.terms_and_conditions || '',
    bill_to: {
      name: buyer?.full_name || inv.buyer_name || '', email: inv.buyer_email, phone: buyer?.phone || '',
      address_line1: buyer?.address_line1 || '', address_line2: buyer?.address_line2 || '',
      city: buyer?.city || '', state: buyer?.state || '', zip: buyer?.zip || '', country: buyer?.country || '',
    },
  };
}
