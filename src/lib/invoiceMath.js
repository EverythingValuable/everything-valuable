// Invoice arithmetic, shared by the site (live preview) and the server (the numbers that count).

export const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const sum = (list, k) => r2(list.reduce((t, x) => t + (Number(x[k]) || 0), 0));

export const INVOICE_OPEN = ['draft', 'sent', 'payment_reported'];
export const DELIVERY = ['shippers', 'pickup', 'seller_ships'];
// What the seller may change from the browser, while the invoice is unpaid
export const INVOICE_SELLER_FIELDS = ['extras', 'tax_rate', 'payment_link', 'payment_instructions', 'due_days', 'notes', 'delivery'];

// The lines on an invoice (older invoices hold one item in flat fields)
export function linesOf(inv) {
  if (Array.isArray(inv?.items) && inv.items.length) return inv.items;
  if (!inv?.item_id || !(inv.item_price > 0)) return [];
  return [{ item_id: inv.item_id, ev_id: inv.item_ev_id || '', title: inv.item_title || '', price: r2(inv.item_price),
    service_fee: r2(inv.service_fee), fee_credit: r2(inv.fee_credit), how: inv.purchase_method || '' }];
}

export function invoiceHasItem(inv, itemId) {
  return linesOf(inv).some((l) => l.item_id === itemId);
}

// Totals. The site shows them live; the server works them out again and its numbers are the ones saved.
// Sales tax is on the items and extras after the fee credit.
export function invoiceTotals(inv) {
  const items = linesOf(inv);
  const extras = (Array.isArray(inv.extras) ? inv.extras : [])
    .map((e) => ({ label: String(e?.label || '').trim().slice(0, 80), amount: r2(e?.amount) }))
    .filter((e) => e.label && e.amount);
  const items_total = sum(items, 'price');
  const fee_credit = sum(items, 'fee_credit');
  const extras_total = sum(extras, 'amount');
  const rate = Math.min(25, Math.max(0, Number(inv.tax_rate) || 0));
  const tax_amount = r2(Math.max(0, items_total + extras_total - fee_credit) * rate / 100);
  return {
    items,
    item_ids: items.map((l) => l.item_id),
    item_id: items[0]?.item_id || null,
    item_title: items.length === 1 ? items[0].title : items.length ? `${items.length} items` : '',
    item_price: items_total,
    items_total,
    service_fee: sum(items, 'service_fee'),
    fee_credit,
    extras,
    extras_total,
    tax_rate: rate,
    tax_amount,
    total_amount: r2(items_total + extras_total - fee_credit + tax_amount),
  };
}


export const DELIVERY_LABEL = {
  shippers: "Buyer arranges pickup or a shipper",
  pickup: "Pickup only",
  seller_ships: "Seller ships",
};
export const DUE_OPTIONS = [[0, "On receipt"], [3, "In 3 days"], [7, "In 7 days"], [14, "In 14 days"], [30, "In 30 days"]];
export const INVOICE_STATUS = {
  draft: "Draft", sent: "Sent", payment_reported: "Buyer says paid", paid: "Paid", cancelled: "Cancelled",
  pending: "Draft", shipped: "Paid", delivered: "Paid",
};
