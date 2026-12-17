import React from "react";
import { thumb } from "@/lib/utils";
import { linesOf, invoiceTotals } from "@/lib/invoiceMath";
import RichText from "./RichText";

// The invoice as the buyer receives it and as it prints. It comes from the seller: their name,
// address, payment details and terms. Everything Valuable appears only on the fee credit line.

const fmt = (n) => `${Number(n) < 0 ? "−" : ""}$${Math.abs(Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (iso) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");
const HOW = { make_it_mine: "Bought with Make It Mine", bid: "Won", prisometer: "Won when the PRI$OMETER met the bid", seller_accepted: "Offer accepted", manual: "Sold" };
const initials = (name) => String(name || "").split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 3).toUpperCase();

// What the invoice shows: frozen details once sent; the seller's current settings while a draft
export function invoiceView(inv, { profile, buyerProfile } = {}) {
  const p = profile || {};
  const b = buyerProfile || {};
  const seller = inv.seller || {
    name: p.display_name || inv.seller_email, logo_url: p.logo_url || "", email: p.contact_email || inv.seller_email,
    phone: p.phone || "", website: p.website || "", address_line1: p.address_line1 || "", city: p.city || "", state: p.state || "", zip: p.zip || "",
  };
  const shipping = inv.shipping || {
    pickup_available: p.pickup_available !== false, pickup_details: p.pickup_details || "", seller_ships: !!p.seller_ships,
    shippers: (p.shippers || []).filter((s) => s?.name), shipping_info: p.shipping_info || "",
  };
  const bill_to = inv.bill_to || {
    name: b.full_name || inv.buyer_name || "", email: inv.buyer_email, phone: b.phone || "",
    address_line1: b.address_line1 || "", address_line2: b.address_line2 || "", city: b.city || "", state: b.state || "", zip: b.zip || "",
  };
  const due_date = inv.due_date || (Number(inv.due_days) >= 0 ? new Date(Date.now() + Number(inv.due_days || 0) * 864e5).toISOString() : null);
  return { ...inv, ...invoiceTotals(inv), seller, shipping, bill_to, terms: inv.terms ?? p.terms_and_conditions ?? "", due_date, issued: inv.sent_at || new Date().toISOString() };
}

// One paragraph on how the buyer gets their items, for this invoice
export function deliveryText(v) {
  const s = v.shipping || {};
  const name = v.seller?.name || "The seller";
  const place = [v.seller?.city, v.seller?.state].filter(Boolean).join(", ");
  const pickup = s.pickup_available ? `Pick up${place ? ` in ${place}` : ""}${s.pickup_details ? ` (${s.pickup_details.replace(/\.$/, "")})` : ""}` : "";
  if (v.delivery === "seller_ships") return `${name} ships your items. Shipping is on this invoice.`;
  if (v.delivery === "pickup") return pickup ? `${pickup}.` : `${name} will arrange pickup with you.`;
  const shippers = (s.shippers || []).length;
  const lead = s.seller_ships ? "" : `${name} doesn’t ship. `;
  const rest = `a shipper of your choice collect your purchase${shippers ? ", such as one of these:" : "."}`;
  return `${lead}${pickup ? `${pickup}, or have ${rest}` : `Have ${rest}`}`;
}

function Block({ label, children, className = "" }) {
  return (
    <div className={className}>
      <p className="m-0 mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6b6b6b]">{label}</p>
      {children}
    </div>
  );
}

export default function InvoiceDocument({ view: v, compact = false }) {
  const s = v.seller || {};
  const bt = v.bill_to || {};
  const lines = linesOf(v);
  const cityLine = [[s.city, s.state].filter(Boolean).join(", "), s.zip].filter(Boolean).join(" ");
  const buyerCity = [[bt.city, bt.state].filter(Boolean).join(", "), bt.zip].filter(Boolean).join(" ");
  const shippers = v.delivery === "seller_ships" ? [] : (v.shipping?.shippers || []);
  const safeLink = /^https:\/\//i.test(v.payment_link || "") ? v.payment_link : null;

  return (
    <article className={`invoice-doc bg-white text-[#171717] ${compact ? "p-6" : "p-8 md:p-12"} text-[13px] leading-relaxed`}>
      <header className="flex flex-wrap items-start justify-between gap-6">
        <div className="flex items-start gap-3.5 min-w-0">
          {s.logo_url ? (
            <img src={s.logo_url} alt="" className="h-12 w-12 rounded-lg object-contain border border-[#ececea]" />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#171717] text-sm font-semibold text-white">{initials(s.name)}</div>
          )}
          <div className="min-w-0">
            <p className="m-0 text-lg font-semibold leading-tight">{s.name}</p>
            <p className="m-0 mt-1 text-[#525252]">{[s.address_line1, cityLine].filter(Boolean).join(" · ")}</p>
            <p className="m-0 text-[#525252]">{[s.phone, s.email].filter(Boolean).join(" · ")}</p>
            {s.website && <p className="m-0 text-[#525252]">{s.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}</p>}
          </div>
        </div>
        <div className="text-right">
          <p className="m-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6b6b6b]">Invoice</p>
          <p className="m-0 mt-0.5 text-xl font-semibold tabular-nums">{v.number || "Draft"}</p>
          <p className="m-0 mt-1 text-[#525252]">{v.status === "draft" ? "Not sent yet" : `Issued ${day(v.issued)}`}</p>
          <p className="m-0 text-[#525252]">{Number(v.due_days) === 0 ? "Due on receipt" : `Due ${day(v.due_date)}`}</p>
        </div>
      </header>

      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        <Block label="Bill to">
          <p className="m-0 font-medium">{bt.name || bt.email}</p>
          {bt.address_line1 && <p className="m-0 text-[#525252]">{bt.address_line1}{bt.address_line2 ? `, ${bt.address_line2}` : ""}</p>}
          {buyerCity && <p className="m-0 text-[#525252]">{buyerCity}</p>}
          <p className="m-0 text-[#525252]">{bt.email}</p>
        </Block>
        <Block label="Delivery">
          <p className="m-0 text-[#404040]">{deliveryText(v)}</p>
          {shippers.length > 0 && (
            <ul className="m-0 mt-1 list-none p-0 text-[#525252]">
              {shippers.map((x, i) => <li key={i}>{[x.name, x.phone, x.email].filter(Boolean).join(" · ")}</li>)}
            </ul>
          )}
          {v.shipping?.shipping_info && <p className="m-0 mt-1 text-[#525252]">{v.shipping.shipping_info}</p>}
        </Block>
      </div>

      <table className="mt-8 w-full border-collapse">
        <thead>
          <tr className="text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6b6b6b]">
            {!compact && <th className="w-14 border-b border-[#171717] pb-2.5 font-semibold"><span className="sr-only">Photo</span></th>}
            <th className="border-b border-[#171717] pb-2.5 font-semibold">Item</th>
            <th className="border-b border-[#171717] pb-2.5 font-semibold whitespace-nowrap px-3">Item ID</th>
            <th className="border-b border-[#171717] pb-2.5 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.item_id} className="align-top">
              {!compact && (
                <td className="border-b border-[#ececea] py-3.5 pr-3">
                  {l.image ? <img src={thumb(l.image, 120)} alt="" className="h-11 w-11 rounded-md object-cover" /> : <div className="h-11 w-11 rounded-md bg-[#f5f5f4]" />}
                </td>
              )}
              <td className="border-b border-[#ececea] py-3.5">
                <p className="m-0 font-medium">{l.title}</p>
                <p className="m-0 text-xs text-[#6b6b6b]">{HOW[l.how] || "Sold"}{l.sold_at ? ` on ${day(l.sold_at)}` : ""}</p>
              </td>
              <td className="border-b border-[#ececea] py-3.5 px-3 whitespace-nowrap tabular-nums text-[#404040]">{l.ev_id}</td>
              <td className="border-b border-[#ececea] py-3.5 text-right tabular-nums">{fmt(l.price)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-5 ml-auto w-full max-w-sm space-y-1.5 tabular-nums">
        <Row label="Items" value={fmt(v.items_total)} />
        {(v.extras || []).map((e, i) => <Row key={i} label={e.label} value={fmt(e.amount)} />)}
        {v.fee_credit > 0 && <Row label="Credit for your Everything Valuable service fee" value={fmt(-v.fee_credit)} />}
        {v.tax_amount > 0 && <Row label={`Sales tax (${v.tax_rate}%)`} value={fmt(v.tax_amount)} />}
        <div className="flex items-baseline justify-between gap-4 border-t border-[#171717] pt-2.5 text-[15px] font-semibold">
          <span>Total due</span><span>{fmt(v.total_amount)}</span>
        </div>
      </div>

      {(v.payment_instructions || safeLink) && (
        <Block label="How to pay" className="mt-8">
          {v.payment_instructions && <RichText text={v.payment_instructions} className="text-[#404040]" />}
          {safeLink && <p className="m-0 mt-1 text-[#404040]">Pay online: <a href={safeLink} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 break-all">{safeLink.replace(/^https:\/\//, "")}</a></p>}
        </Block>
      )}
      {v.notes && (
        <Block label="Note" className="mt-6">
          <p className="m-0 whitespace-pre-wrap text-[#404040]">{v.notes}</p>
        </Block>
      )}
      {v.terms && (
        <Block label="Terms of sale" className="mt-6">
          <p className="m-0 whitespace-pre-wrap text-[12px] text-[#525252]">{v.terms}</p>
        </Block>
      )}

      <footer className="mt-10 flex flex-wrap justify-between gap-2 border-t border-[#ececea] pt-4 text-xs text-[#6b6b6b]">
        <span>Questions? {[s.email, s.phone].filter(Boolean).join(" · ")}</span>
        <span>Thank you for your purchase</span>
      </footer>
    </article>
  );
}

function Row({ label, value }) {
  return <div className="flex items-baseline justify-between gap-4 text-[#404040]"><span>{label}</span><span>{value}</span></div>;
}
