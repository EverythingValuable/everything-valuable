import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { callFunction } from "@/lib/callFunction";
import { DELIVERY_LABEL, DUE_OPTIONS, INVOICE_STATUS, linesOf, invoiceTotals } from "@/lib/invoiceMath";
import InvoiceDocument, { invoiceView } from "@/components/invoice/InvoiceDocument";
import { Btn, Card, Field, INPUT, TEXTAREA, Notice, Spinner } from "../ui";
import { useProfile, useRefresh } from "../data";

const fmt = (n) => `${Number(n) < 0 ? "−" : ""}$${Math.abs(Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (iso) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const HOW = { make_it_mine: "Make It Mine", bid: "Won in the preview", prisometer: "PRI$OMETER", seller_accepted: "Offer you accepted", manual: "Sold" };
const amountOf = (v) => {
  const s = String(v ?? "").trim();
  const n = Number(s.replace(/[^0-9.]/g, "")) || 0;
  return s.startsWith("-") || s.startsWith("−") ? -n : n;
};

export default function InvoiceEditor() {
  const { id } = useParams();
  const refresh = useRefresh();
  const { data: profile } = useProfile();
  const { data: inv, isLoading, refetch } = useQuery({
    queryKey: ["seller-invoice", id],
    queryFn: () => base44.entities.Invoice.filter({ id }).then((r) => r[0] || null),
  });
  const { data: buyerProfile } = useQuery({
    queryKey: ["invoice-buyer", inv?.buyer_email],
    queryFn: () => base44.entities.BuyerProfile.filter({ user_email: inv.buyer_email }).then((r) => r[0] || null),
    enabled: !!inv?.buyer_email && !inv?.bill_to,
  });
  const [f, setF] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    if (!inv || dirty) return;
    setF({
      extras: (inv.extras || []).map((e) => ({ label: e.label, amount: String(e.amount) })),
      tax_rate: inv.tax_rate ? String(inv.tax_rate) : "",
      payment_link: inv.payment_link || "", payment_instructions: inv.payment_instructions || "",
      due_days: inv.due_days ?? 7, notes: inv.notes || "", delivery: inv.delivery || "shippers",
    });
  }, [inv, dirty]);

  if (isLoading) return <Spinner />;
  if (!inv) return <Card className="p-8 text-center text-sm text-[#525252]">This invoice couldn’t be found. <Link to="/seller/results" className="font-semibold underline">Back to Results</Link></Card>;
  if (!f) return <Spinner />;

  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setDirty(true); setMsg(null); };
  const payload = () => ({
    extras: f.extras.map((e) => ({ label: e.label.trim(), amount: amountOf(e.amount) })).filter((e) => e.label && e.amount),
    tax_rate: Number(String(f.tax_rate).replace(/[^0-9.]/g, "")) || 0,
    payment_link: f.payment_link.trim(), payment_instructions: f.payment_instructions, due_days: Number(f.due_days),
    notes: f.notes, delivery: f.delivery,
  });
  const open = ["draft", "sent", "payment_reported"].includes(inv.status);
  const draftView = invoiceView({ ...inv, ...payload() }, { profile, buyerProfile });
  const totals = invoiceTotals({ ...inv, ...payload() });
  const lines = linesOf(inv);
  const buyer = draftView.bill_to?.name || inv.buyer_email;
  const firstName = String(buyer).split(/[\s@]/)[0];

  const save = async () => {
    if (!dirty) return true;
    if (f.payment_link && !/^https:\/\//i.test(f.payment_link.trim())) { setMsg({ tone: "red", text: "The payment link has to start with https://" }); return false; }
    try {
      await base44.entities.Invoice.update(inv.id, payload());
      setDirty(false);
      await refetch();
      return true;
    } catch (e) { setMsg({ tone: "red", text: e.response?.data?.error || e.message }); return false; }
  };

  const act = async (action, done) => {
    setBusy(action); setMsg(null);
    try {
      if (action !== "mark_paid" && action !== "unmark_paid" && !(await save())) { setBusy(null); return; }
      await callFunction("invoiceAction", { action, invoiceId: inv.id });
      await refetch(); await refresh("seller-invoices");
      setMsg({ tone: "green", text: done });
    } catch (e) { setMsg({ tone: "red", text: e.message }); }
    setBusy(null);
  };

  const sentBefore = inv.status !== "draft";
  const replyTo = profile?.contact_email || inv.seller_email;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="m-0 text-[13px] text-[#6b6b6b]"><Link to="/seller/results" className="hover:underline">Results</Link> / Invoice</p>
          <h1 className="m-0 mt-1 text-[30px] font-semibold leading-tight tracking-[-0.02em]">Invoice {inv.number || ""}</h1>
          <p className="m-0 mt-1.5 text-sm text-[#525252]">{buyer} · {lines.length} {lines.length === 1 ? "item" : "items"} · {INVOICE_STATUS[inv.status] || inv.status}{inv.sent_at ? ` · sent ${day(inv.sent_at)}` : ""}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {inv.status !== "cancelled" && <Btn size="sm" href={`/invoice/${inv.id}?print=1`} target="_blank" rel="noopener">Download PDF</Btn>}
          {open && <Btn size="sm" variant="dark" disabled={!!busy} onClick={() => act("send", `Sent to ${inv.buyer_email}. It’s in their account too.`)}>{busy === "send" ? "Sending…" : sentBefore ? "Send again" : "Send invoice"}</Btn>}
          {["sent", "payment_reported"].includes(inv.status) && <Btn size="sm" variant="dark" disabled={!!busy} onClick={() => act("mark_paid", "Marked paid. The buyer has been told.")}>Mark as paid</Btn>}
          {inv.status === "paid" && <Btn size="sm" disabled={!!busy} onClick={() => act("unmark_paid", "Marked unpaid again.")}>Undo paid</Btn>}
        </div>
      </header>

      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {inv.status === "payment_reported" && <Notice>{firstName} says they sent payment{inv.buyer_reported_paid_at ? ` on ${day(inv.buyer_reported_paid_at)}` : ""}. Check your account, then press Mark as paid.</Notice>}
      {inv.status === "cancelled" && <Notice tone="red">This sale was cancelled, so the invoice is closed.</Notice>}
      {inv.status === "paid" && <Notice tone="green">Paid{inv.paid_at ? ` ${day(inv.paid_at)}` : ""}. Next: pickup or shipping.</Notice>}

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
          <Card className="flex flex-col gap-2 p-6" aria-labelledby="iv-bill">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="iv-bill" className="m-0 text-base font-semibold">Bill to</h2>
              <span className="text-xs text-[#6b6b6b]">{inv.bill_to ? "As it was when you sent it" : "From the buyer’s profile"}</span>
            </div>
            <p className="m-0 text-sm"><span className="font-medium">{draftView.bill_to?.name || "No name yet"}</span> · {inv.buyer_email}</p>
            <p className="m-0 text-sm text-[#525252]">{[draftView.bill_to?.address_line1, [draftView.bill_to?.city, draftView.bill_to?.state].filter(Boolean).join(", "), draftView.bill_to?.zip].filter(Boolean).join(" · ") || "No address on their profile yet."}</p>
          </Card>

          <Card className="flex flex-col gap-3 p-6" aria-labelledby="iv-items">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="iv-items" className="m-0 text-base font-semibold">Items</h2>
              <span className="inline-flex items-center gap-1.5 text-xs text-[#6b6b6b]"><Lock className="h-3.5 w-3.5" aria-hidden="true" /> Sale prices and the fee credit are locked</span>
            </div>
            {lines.length > 1 && <p className="m-0 text-[13px] text-[#525252]">Everything {firstName} won from you since the last invoice is on this one.</p>}
            <ul className="m-0 list-none divide-y divide-[#eeebe3] p-0">
              {lines.map((l) => (
                <li key={l.item_id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <span className="min-w-0">
                    <Link to={`/seller/item/${l.item_id}`} className="font-medium hover:underline">{l.title}</Link>
                    <span className="block text-xs text-[#6b6b6b]">{[l.ev_id, HOW[l.how], l.sold_at ? day(l.sold_at) : ""].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="tabular-nums">{fmt(l.price)}</span>
                </li>
              ))}
              <li className="flex items-center justify-between gap-3 py-3 text-sm">
                <span className="min-w-0"><span className="font-medium">Fee credit</span><span className="block text-xs text-[#6b6b6b]">Half of {firstName}’s Everything Valuable service fee</span></span>
                <span className="tabular-nums">{fmt(-totals.fee_credit)}</span>
              </li>
            </ul>
          </Card>

          <Card className="flex flex-col gap-3 p-6" aria-labelledby="iv-extras">
            <h2 id="iv-extras" className="m-0 text-base font-semibold">Add to the invoice</h2>
            {f.extras.map((e, k) => (
              <div key={k} className="grid grid-cols-[1fr_130px_auto] gap-2">
                <input aria-label={`Line ${k + 1} description`} className={INPUT} value={e.label} disabled={!open} placeholder="Description" onChange={(ev) => set("extras", f.extras.map((x, j) => (j === k ? { ...x, label: ev.target.value } : x)))} />
                <input aria-label={`Line ${k + 1} amount`} className={INPUT + " text-right tabular-nums"} inputMode="decimal" value={e.amount} disabled={!open} placeholder="$0.00" onChange={(ev) => set("extras", f.extras.map((x, j) => (j === k ? { ...x, amount: ev.target.value.replace(/[^0-9.\-−]/g, "") } : x)))} />
                <button type="button" disabled={!open} onClick={() => set("extras", f.extras.filter((_, j) => j !== k))} className="h-10 rounded-[10px] px-3 text-[13px] text-[#b4091a] hover:bg-[#fdecee] disabled:opacity-40">Remove</button>
              </div>
            ))}
            {open && (
              <div className="flex flex-wrap gap-2">
                {["Shipping", "Crating and handling", "Insurance"].filter((l) => !f.extras.some((e) => e.label === l)).map((l) => (
                  <button key={l} type="button" onClick={() => set("extras", [...f.extras, { label: l, amount: "" }])} className="h-9 rounded-[9px] border border-dashed border-[#d4d4d4] px-3 text-[13px] text-[#525252] hover:border-[#a3a3a3]">+ {l}</button>
                ))}
                <button type="button" onClick={() => set("extras", [...f.extras, { label: "Discount", amount: "-" }])} className="h-9 rounded-[9px] border border-dashed border-[#d4d4d4] px-3 text-[13px] text-[#525252] hover:border-[#a3a3a3]">+ Discount</button>
                <button type="button" onClick={() => set("extras", [...f.extras, { label: "", amount: "" }])} className="h-9 rounded-[9px] border border-dashed border-[#d4d4d4] px-3 text-[13px] text-[#525252] hover:border-[#a3a3a3]">+ Other line</button>
              </div>
            )}
            <Field label="Sales tax rate" optional hint="On the items and extras after the fee credit. Your call as the seller." className="max-w-[220px]">
              <input className={INPUT} inputMode="decimal" value={f.tax_rate} disabled={!open} placeholder="%" onChange={(e) => set("tax_rate", e.target.value.replace(/[^0-9.]/g, ""))} />
            </Field>
            <p className="m-0 text-xs text-[#6b6b6b]">Your shipping details, shippers list and terms of sale come from <Link to="/seller/account#shipping" className="underline underline-offset-2">Account</Link> and print on every invoice.</p>
          </Card>

          <Card className="flex flex-col gap-4 p-6" aria-labelledby="iv-paid">
            <h2 id="iv-paid" className="m-0 text-base font-semibold">Getting paid</h2>
            <Field label="Payment link" optional hint="Your own Stripe, PayPal or Square link. The buyer gets a Pay button that opens it."><input className={INPUT} value={f.payment_link} disabled={!open} placeholder="https://" onChange={(e) => set("payment_link", e.target.value.trim())} /></Field>
            <Field label="Payment instructions" hint="Simple HTML works: <p>, <strong>, <ul><li>, <a href>, <br>."><textarea className={TEXTAREA + " font-mono text-[13px]"} rows={5} value={f.payment_instructions} disabled={!open} onChange={(e) => set("payment_instructions", e.target.value)} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Due">
                <select className={INPUT} value={f.due_days} disabled={!open} onChange={(e) => set("due_days", Number(e.target.value))}>{DUE_OPTIONS.map(([d, l]) => <option key={d} value={d}>{l}</option>)}</select>
              </Field>
              <Field label="Pickup and shipping">
                <select className={INPUT} value={f.delivery} disabled={!open} onChange={(e) => set("delivery", e.target.value)}>{Object.entries(DELIVERY_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              </Field>
            </div>
            <Field label={`Note to ${firstName}`} optional><textarea className={TEXTAREA} rows={2} value={f.notes} disabled={!open} onChange={(e) => set("notes", e.target.value)} /></Field>
            {open && <div><Btn size="sm" disabled={!dirty || !!busy} onClick={async () => { setBusy("save"); if (await save()) setMsg({ tone: "green", text: "Saved." }); setBusy(null); }}>{busy === "save" ? "Saving…" : dirty ? "Save changes" : "Saved"}</Btn></div>}
          </Card>
        </div>

        <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-5 lg:sticky lg:top-6">
          <Card className="flex flex-col gap-2 p-6 tabular-nums" aria-labelledby="iv-total">
            <h2 id="iv-total" className="m-0 mb-1 text-base font-semibold">Total</h2>
            <Line label="Items" value={fmt(totals.items_total)} />
            <Line label="Fee credit" value={fmt(-totals.fee_credit)} />
            {totals.extras.map((e, i) => <Line key={i} label={e.label} value={fmt(e.amount)} />)}
            {totals.tax_amount > 0 && <Line label={`Sales tax (${totals.tax_rate}%)`} value={fmt(totals.tax_amount)} />}
            <div className="mt-1 flex items-baseline justify-between border-t border-[#171717] pt-2.5 text-[15px] font-semibold"><span>{firstName} owes you</span><span>{fmt(totals.total_amount)}</span></div>
          </Card>

          {open && (
            <Card className="flex flex-col gap-2 p-6 text-[13px] text-[#404040]">
              <h2 className="m-0 mb-1 text-base font-semibold">When you press Send</h2>
              <p className="m-0">{firstName} gets an email from {draftView.seller?.name}. Replies go to {replyTo}.</p>
              <p className="m-0">The invoice shows up in their account{f.payment_link ? " with a Pay button that opens your payment link" : ""}.</p>
              <p className="m-0">When they tap “I’ve sent payment”, you get an alert here and by email. Confirm it, or mark it paid yourself any time.</p>
              {inv.status === "draft" && (
                <p className="m-0 mt-1 text-[#6b6b6b]">Prefer your own email? Download the PDF, send it yourself, then <button type="button" disabled={!!busy} onClick={() => act("mark_sent", "Marked sent. It’s in the buyer’s account now.")} className="font-semibold text-[#171717] underline underline-offset-2">mark it sent</button> so it shows in {firstName}’s account.</p>
              )}
            </Card>
          )}

          <div>
            <p className="m-0 mb-2 text-[13px] font-medium text-[#525252]">Preview</p>
            <div className="overflow-hidden rounded-[14px] border border-[#e4e1d8]">
              <InvoiceDocument view={draftView} compact />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Line({ label, value }) {
  return <div className="flex items-baseline justify-between gap-3 text-sm text-[#404040]"><span>{label}</span><span>{value}</span></div>;
}
