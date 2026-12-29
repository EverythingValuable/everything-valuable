// Everything a seller or buyer does to an invoice, other than the seller's edits:
//   create       seller: put a sold lot that has no invoice yet onto one
//   send         seller: email it to the buyer (from the seller's name, replies to the seller) and show it in their account
//   mark_sent    seller: they emailed the PDF themselves; show it in the buyer's account
//   report_paid  buyer:  "I've sent payment", which alerts the seller
//   mark_paid    seller: confirm the payment arrived (or mark it paid any time)
//   unmark_paid  seller: undo a mistaken "paid"
import { createClientFromRequest } from '../shim.js';
import { addSaleToInvoice, freezeDetails, invoiceTotals, linesOf, INVOICE_OPEN } from '../invoices.js';
import { safeHtml } from '../../src/lib/safeHtml.js';

const SITE = 'https://everythingvaluable.com';
const json = (body, status = 200) => Response.json(body, { status });
const money = (n) => `$${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' });

function invoiceEmail(inv, link) {
  const s = inv.seller || {};
  const rows = linesOf(inv).map((l) => `<tr><td style="padding:10px 0;border-bottom:1px solid #ececea;font-size:14px;color:#171717">${esc(l.title)}<br><span style="font-size:12px;color:#6b6b6b">${esc(l.ev_id)}</span></td><td style="padding:10px 0;border-bottom:1px solid #ececea;font-size:14px;text-align:right">${money(l.price)}</td></tr>`).join('')
    + (inv.extras || []).map((e) => `<tr><td style="padding:8px 0;font-size:14px;color:#404040">${esc(e.label)}</td><td style="padding:8px 0;font-size:14px;text-align:right">${money(e.amount)}</td></tr>`).join('')
    + (inv.fee_credit ? `<tr><td style="padding:8px 0;font-size:14px;color:#404040">Credit for your Everything Valuable service fee</td><td style="padding:8px 0;font-size:14px;text-align:right">−${money(inv.fee_credit)}</td></tr>` : '')
    + (inv.tax_amount ? `<tr><td style="padding:8px 0;font-size:14px;color:#404040">Sales tax (${inv.tax_rate}%)</td><td style="padding:8px 0;font-size:14px;text-align:right">${money(inv.tax_amount)}</td></tr>` : '');
  return `<!DOCTYPE html><html><body style="margin:0;background:#f5f5f4;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:28px 12px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #e7e5e4;border-radius:12px;padding:28px">
<tr><td><p style="margin:0;font-size:18px;font-weight:600;color:#171717">${esc(s.name)}</p>
<p style="margin:4px 0 0;font-size:13px;color:#6b6b6b">Invoice ${esc(inv.number)} · due ${esc(inv.due_date ? day(inv.due_date) : 'on receipt')}</p></td></tr>
<tr><td style="padding-top:20px;font-size:14px;color:#404040;line-height:1.6">Hello${inv.bill_to?.name ? ` ${esc(inv.bill_to.name.split(' ')[0])}` : ''}, here is your invoice from ${esc(s.name)}.</td></tr>
<tr><td style="padding-top:16px"><table width="100%" cellpadding="0" cellspacing="0">${rows}
<tr><td style="padding:12px 0 0;border-top:1px solid #171717;font-size:15px;font-weight:600">Total due</td><td style="padding:12px 0 0;border-top:1px solid #171717;font-size:15px;font-weight:600;text-align:right">${money(inv.total_amount)}</td></tr></table></td></tr>
${inv.payment_instructions ? `<tr><td style="padding-top:20px"><p style="margin:0 0 6px;font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:#6b6b6b">How to pay</p><div style="font-size:14px;line-height:1.6;color:#404040">${safeHtml(inv.payment_instructions)}</div></td></tr>` : ''}
<tr><td style="padding-top:24px;text-align:center"><a href="${esc(link)}" style="display:inline-block;background:#171717;color:#fff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:9px">View and pay your invoice</a></td></tr>
<tr><td style="padding-top:20px;font-size:12px;color:#6b6b6b;line-height:1.6">You can download a PDF from the invoice page. Reply to this email with any questions for ${esc(s.name)}.</td></tr>
</table></td></tr></table></body></html>`;
}

export default async function handler(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return json({ error: 'Sign in first.' }, 401);
    const { action, invoiceId, itemId } = await req.json();
    const db = base44.asServiceRole.entities;
    const admin = ['admin', 'super_admin'].includes(user.role);

    if (action === 'create') {
      const item = itemId ? await db.Item.get(itemId) : null;
      if (!item || (item.seller_email !== user.email && !admin)) return json({ error: 'Item not found.' }, 404);
      if (item.status !== 'sold' || !item.sold_to_email || !(item.sold_price > 0)) return json({ error: 'Only sold items go on an invoice.' }, 409);
      if (item.fee_status === 'failed') return json({ error: 'The buyer’s card was declined for the service fee. This item goes on an invoice by itself once the fee is paid.' }, 409);
      const inv = await addSaleToInvoice(base44, item, { price: item.sold_price, buyer: item.sold_to_email, how: item.sold_via || 'manual' });
      return json({ success: true, invoice: inv });
    }

    let inv = invoiceId ? await db.Invoice.get(invoiceId) : null;
    if (!inv) return json({ error: 'Invoice not found.' }, 404);
    const isSeller = inv.seller_email === user.email || admin;
    const isBuyer = inv.buyer_email === user.email;
    const now = new Date().toISOString();

    if (action === 'report_paid') {
      if (!isBuyer || inv.status === 'draft') return json({ error: 'Invoice not found.' }, 404);
      if (inv.status !== 'sent') return json({ error: inv.status === 'paid' ? 'This invoice is already paid.' : 'You already let the seller know.' }, 409);
      await db.Invoice.update(inv.id, { status: 'payment_reported', buyer_reported_paid_at: now });
      await base44.asServiceRole.integrations.Core.SendEmail({
        from_name: 'Everything Valuable', to: inv.seller_email,
        subject: `${inv.bill_to?.name || inv.buyer_email} says they paid invoice ${inv.number}`,
        body: `${inv.bill_to?.name || inv.buyer_email} says they sent payment of ${money(inv.total_amount)} for invoice ${inv.number}. Check your account, then mark it paid: ${SITE}/seller/invoice/${inv.id}`,
      }).catch(() => {});
      return json({ success: true, status: 'payment_reported' });
    }

    if (!isSeller) return json({ error: isBuyer ? 'Only the seller can do that.' : 'Invoice not found.' }, isBuyer ? 403 : 404);

    if (action === 'send' || action === 'mark_sent') {
      if (!INVOICE_OPEN.includes(inv.status)) return json({ error: inv.status === 'paid' ? 'This invoice is already paid.' : 'This sale was cancelled.' }, 409);
      if (!linesOf(inv).length) return json({ error: 'This invoice has no items.' }, 409);
      // An item whose fee was declined comes off; the paid ones go ahead (server/fees.js adds it back once paid)
      const paid = [];
      for (const l of linesOf(inv)) if ((await db.Item.get(l.item_id))?.fee_status !== 'failed') paid.push(l);
      if (!paid.length) return json({ error: 'The buyer’s card was declined for the service fee on this invoice. We’ll email you when it’s paid.' }, 409);
      if (paid.length < linesOf(inv).length) inv = await db.Invoice.update(inv.id, invoiceTotals({ ...inv, items: paid }));
      const details = await freezeDetails(base44, inv);
      const sentAt = inv.sent_at || now;
      const due = new Date(new Date(sentAt).getTime() + (Number(inv.due_days) || 0) * 86400000).toISOString();
      const patch = { ...details, status: inv.status === 'draft' ? 'sent' : inv.status, sent_at: sentAt, due_date: due, sent_by_email: action === 'send' };
      const updated = await db.Invoice.update(inv.id, patch);
      if (action === 'send') {
        await base44.asServiceRole.integrations.Core.SendEmail({
          from_name: details.seller.name,
          reply_to: details.seller.email,
          to: inv.buyer_email,
          subject: `Invoice ${inv.number} from ${details.seller.name}`,
          body: invoiceEmail(updated, `${SITE}/invoice/${inv.id}`),
        });
      }
      return json({ success: true, invoice: updated });
    }

    if (action === 'mark_paid') {
      if (!['sent', 'payment_reported'].includes(inv.status)) return json({ error: inv.status === 'draft' ? 'Send the invoice first, or mark it sent.' : 'This invoice can’t be marked paid.' }, 409);
      const updated = await db.Invoice.update(inv.id, { status: 'paid', paid_at: now });
      await base44.asServiceRole.integrations.Core.SendEmail({
        from_name: inv.seller?.name || 'Everything Valuable', reply_to: inv.seller?.email || inv.seller_email, to: inv.buyer_email,
        subject: `Payment received: invoice ${inv.number}`,
        body: `${inv.seller?.name || 'The seller'} confirmed your payment of ${money(inv.total_amount)} for invoice ${inv.number}. Next: pickup or shipping, as set out on your invoice: ${SITE}/invoice/${inv.id}`,
      }).catch(() => {});
      return json({ success: true, invoice: updated });
    }

    if (action === 'unmark_paid') {
      if (inv.status !== 'paid') return json({ error: 'This invoice isn’t marked paid.' }, 409);
      const updated = await db.Invoice.update(inv.id, { status: inv.buyer_reported_paid_at ? 'payment_reported' : 'sent', paid_at: null });
      return json({ success: true, invoice: updated });
    }

    return json({ error: 'Unknown action' }, 400);
  } catch (error) {
    return json({ error: error.message }, 500);
  }
}
