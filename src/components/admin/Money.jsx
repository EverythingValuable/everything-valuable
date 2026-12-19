// Admin money pages: Transactions, Invoices, Fees, Revenue and Payouts.
// Everything Valuable never holds the price of a lot: buyers pay sellers on the seller's invoice.
// Its income is the service fee (10% + $30) charged to the winner's card; half comes back to the buyer as a credit
// on the seller's invoice, so the seller gives up that half.
import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Pill, Stat, Stats, Table, Toolbar, Section, useAll, money, day, matches, linkClass, feeFor, useTestInbox } from "./kit";

const HOW = { bid: "Winning bid", preview_bid: "Winning bid", make_it_mine: "Make It Mine", prisometer: "PRI$OMETER", seller_accepted: "Offer accepted", accepted_offer: "Offer accepted" };
const FEE = { charged: ["Charged", "good"], failed: ["Card declined", "bad"], awaiting_card_processing: ["Not charged yet", "warn"], void: ["Cancelled", "plain"], pending: ["Not charged yet", "warn"] };
const INV = { draft: ["Draft", "plain"], sent: ["Sent, unpaid", "warn"], payment_reported: ["Buyer says paid", "info"], paid: ["Paid", "good"], void: ["Cancelled", "plain"], cancelled: ["Cancelled", "plain"] };
const month = (iso) => (iso ? iso.slice(0, 7) : "");
const monthName = (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });

// Leaves out test lots and accounts unless asked to show them
function useReal() {
  const isTest = useTestInbox();
  const [showTest, setShowTest] = useState(false);
  const keep = (x, ...emails) => showTest || (!x?.is_test && !emails.some((e) => isTest(e)));
  const toggle = (
    <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
      <input type="checkbox" checked={showTest} onChange={(e) => setShowTest(e.target.checked)} /> Include test accounts
    </label>
  );
  return { keep, toggle, isTest };
}

function useSales() {
  const { data: items = [], isLoading } = useAll("Item");
  const { data: fees = [] } = useAll("FeeCharge");
  const { data: invoices = [] } = useAll("Invoice");
  return useMemo(() => {
    const feeBy = Object.fromEntries(fees.map((f) => [f.item_id, f]));
    const invBy = {};
    for (const inv of invoices) for (const id of inv.item_ids || (inv.items || []).map((x) => x.item_id || x.id)) if (id) invBy[id] = inv;
    const sales = items.filter((i) => i.status === "sold").map((i) => ({ ...i, fee: feeBy[i.id], invoice: invBy[i.id], when: i.sold_at || i.updated_date }))
      .sort((a, b) => String(b.when).localeCompare(String(a.when)));
    return { sales, fees, invoices, isLoading };
  }, [items, fees, invoices, isLoading]);
}

export function Transactions() {
  const { sales, isLoading } = useSales();
  const { keep, toggle } = useReal();
  const [q, setQ] = useState("");
  const rows = sales.filter((s) => keep(s, s.seller_email, s.sold_to_email)).filter((s) => matches(q, s.title, s.ev_id, s.seller_email, s.sold_to_email));
  const total = rows.reduce((t, s) => t + Number(s.sold_price || 0), 0);
  return (
    <div className="space-y-6">
      <Stats>
        <Stat label="Sales" value={rows.length} />
        <Stat label="Sold for" value={money(total, false)} note="Paid by buyers to sellers" />
        <Stat label="Average sale" value={rows.length ? money(total / rows.length, false) : "—"} />
        <Stat label="Make It Mine" value={rows.filter((s) => s.sold_via === "make_it_mine").length} note="of these sales" />
      </Stats>
      <Toolbar search={q} onSearch={setQ} placeholder="Search item, seller or buyer" right={toggle} />
      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : (
        <Table rows={rows} empty="No sales yet." columns={[
          { key: "when", label: "Date", render: (s) => day(s.when) },
          { key: "lot", label: "Item", render: (s) => <div><Link to={`/item/${s.id}`} target="_blank" className={`${linkClass} font-medium`}>{s.title}</Link><p className="text-xs text-muted-foreground">{s.ev_id}</p></div> },
          { key: "who", label: "Seller → buyer", render: (s) => <span className="text-xs">{s.seller_email}<br />→ {s.sold_to_email || "—"}</span> },
          { key: "how", label: "How", render: (s) => HOW[s.sold_via] || HOW[s.fee?.how] || "—" },
          { key: "price", label: "Price", align: "right", render: (s) => money(s.sold_price) },
          { key: "fee", label: "Service fee", render: (s) => { const [l, t] = FEE[s.fee?.status || s.fee_status] || ["—", "plain"]; return <Pill tone={t}>{l}</Pill>; } },
          { key: "inv", label: "Invoice", render: (s) => { if (!s.invoice) return <Pill tone="warn">Not sent</Pill>; const [l, t] = INV[s.invoice.status] || INV.draft; return <Pill tone={t}>{l}</Pill>; } },
        ]} />
      )}
    </div>
  );
}

export function Invoices() {
  const { data: invoices = [], isLoading } = useAll("Invoice");
  const { keep, toggle } = useReal();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("open");
  const mine = invoices.filter((i) => keep(i, i.seller_email, i.buyer_email));
  const overdue = (i) => i.status === "sent" && i.due_date && new Date(i.due_date) < new Date();
  const GROUPS = [
    ["open", "Waiting on payment", (i) => ["sent", "payment_reported"].includes(i.status)],
    ["overdue", "Overdue", overdue],
    ["paid", "Paid", (i) => i.status === "paid"],
    ["draft", "Drafts", (i) => i.status === "draft"],
    ["all", "All", () => true],
  ];
  const rows = mine.filter(GROUPS.find(([k]) => k === filter)[2]).filter((i) => matches(q, i.number, i.seller_email, i.buyer_email));
  const sum = (f) => mine.filter(f).reduce((t, i) => t + Number(i.total_amount || 0), 0);
  return (
    <div className="space-y-6">
      <Stats>
        <Stat label="Unpaid" value={money(sum((i) => i.status === "sent"), false)} note={`${mine.filter((i) => i.status === "sent").length} invoices`} />
        <Stat label="Overdue" value={mine.filter(overdue).length} tone={mine.some(overdue) ? "bad" : undefined} note="Past their due date" />
        <Stat label="Buyer says paid" value={mine.filter((i) => i.status === "payment_reported").length} note="Seller still to confirm" />
        <Stat label="Paid" value={money(sum((i) => i.status === "paid"), false)} />
      </Stats>
      <p className="text-xs text-muted-foreground">Sellers write and send these invoices, and buyers pay the seller directly. Everything Valuable only watches them.</p>
      <Toolbar search={q} onSearch={setQ} placeholder="Search invoice number, seller or buyer" filters={GROUPS.map(([k, l, f]) => [k, l, mine.filter(f).length])} filter={filter} onFilter={setFilter} right={toggle} />
      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : (
        <Table rows={rows} empty="No invoices here." columns={[
          { key: "no", label: "Invoice", render: (i) => <span className="font-medium">{i.number || "—"}</span> },
          { key: "seller", label: "Seller", render: (i) => i.seller_email },
          { key: "buyer", label: "Buyer", render: (i) => i.buyer_email },
          { key: "sent", label: "Sent", render: (i) => day(i.sent_at) },
          { key: "due", label: "Due", render: (i) => <span className={overdue(i) ? "font-medium text-red-700" : ""}>{day(i.due_date)}</span> },
          { key: "total", label: "Total", align: "right", render: (i) => money(i.total_amount) },
          { key: "status", label: "Status", render: (i) => { const [l, t] = overdue(i) ? ["Overdue", "bad"] : INV[i.status] || INV.draft; return <Pill tone={t}>{l}</Pill>; } },
        ]} />
      )}
    </div>
  );
}

export function Fees() {
  const { fees, isLoading } = useSales();
  const { keep, toggle } = useReal();
  const [filter, setFilter] = useState("all");
  const mine = fees.filter((f) => keep(f, f.buyer_email, f.seller_email));
  const GROUPS = [
    ["all", "All", () => true],
    ["charged", "Charged", (f) => f.status === "charged"],
    ["failed", "Declined", (f) => f.status === "failed"],
    ["waiting", "Not charged yet", (f) => ["awaiting_card_processing", "pending"].includes(f.status)],
  ];
  const rows = mine.filter(GROUPS.find(([k]) => k === filter)[2]).sort((a, b) => String(b.created_date).localeCompare(String(a.created_date)));
  const sum = (f, k = "amount") => mine.filter(f).reduce((t, x) => t + Number(x[k] || 0), 0);
  return (
    <div className="space-y-6">
      <Stats>
        <Stat label="Fees charged" value={money(sum((f) => f.status === "charged"))} />
        <Stat label="Declined cards" value={money(sum((f) => f.status === "failed"))} tone={mine.some((f) => f.status === "failed") ? "bad" : undefined} note={`${mine.filter((f) => f.status === "failed").length} buyers need to update a card`} />
        <Stat label="Not charged yet" value={money(sum((f) => ["awaiting_card_processing", "pending"].includes(f.status)))} note="Card charging isn't switched on yet" />
        <Stat label="Credited to buyers" value={money(sum((f) => f.status === "charged", "credit_to_buyer"))} note="On sellers' invoices" />
      </Stats>
      <p className="text-xs text-muted-foreground">The fee is 10% of the sale plus $30, charged to the winner's card when they win. Half comes back to the buyer as a credit on the seller's invoice.</p>
      <Toolbar filters={GROUPS.map(([k, l, f]) => [k, l, mine.filter(f).length])} filter={filter} onFilter={setFilter} right={toggle} />
      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : (
        <Table rows={rows} empty="No fees here." columns={[
          { key: "when", label: "Date", render: (f) => day(f.paid_at || f.created_date) },
          { key: "lot", label: "Item", render: (f) => <Link to={`/item/${f.item_id}`} target="_blank" className={linkClass}>{f.item_title || f.item_id}</Link> },
          { key: "buyer", label: "Buyer", render: (f) => f.buyer_email },
          { key: "sale", label: "Sale", align: "right", render: (f) => money(f.sale_price, false) },
          { key: "fee", label: "Fee", align: "right", render: (f) => money(f.amount) },
          { key: "credit", label: "Credit", align: "right", render: (f) => money(f.credit_to_buyer) },
          { key: "status", label: "Status", render: (f) => { const [l, t] = FEE[f.status] || ["—", "plain"]; return <span><Pill tone={t}>{l}</Pill>{f.error && f.status === "failed" && <span className="block pt-1 text-xs text-muted-foreground">{f.error}</span>}</span>; } },
        ]} />
      )}
    </div>
  );
}

export function Revenue() {
  const { sales, fees, isLoading } = useSales();
  const { keep, toggle } = useReal();
  const realSales = sales.filter((s) => keep(s, s.seller_email, s.sold_to_email));
  const realFees = fees.filter((f) => keep(f, f.buyer_email, f.seller_email));
  const months = useMemo(() => {
    const by = {};
    const row = (m) => (by[m] ||= { id: m, month: m, sales: 0, gross: 0, fees: 0, charged: 0 });
    for (const s of realSales) { const r = row(month(s.when)); r.sales++; r.gross += Number(s.sold_price || 0); r.fees += s.fee ? Number(s.fee.amount || 0) : feeFor(s.sold_price).fee; }
    for (const f of realFees) if (f.status === "charged") row(month(f.paid_at || f.created_date)).charged += Number(f.amount || 0);
    return Object.values(by).filter((r) => r.month).sort((a, b) => b.month.localeCompare(a.month));
  }, [realSales, realFees]);
  const gross = realSales.reduce((t, s) => t + Number(s.sold_price || 0), 0);
  const earned = months.reduce((t, m) => t + m.fees, 0);
  const charged = months.reduce((t, m) => t + m.charged, 0);
  return (
    <div className="space-y-6">
      <Stats>
        <Stat label="Sold on the site" value={money(gross, false)} note="Goes to sellers" />
        <Stat label="Fees earned" value={money(earned)} note="Everything Valuable's income" />
        <Stat label="Fees collected" value={money(charged)} note="Charged to cards so far" />
        <Stat label="Fee as share of sales" value={gross ? `${((earned / gross) * 100).toFixed(1)}%` : "—"} />
      </Stats>
      <div className="flex justify-end">{toggle}</div>
      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : (
        <Section title="By month">
          <Table rows={months} empty="No sales yet." columns={[
            { key: "month", label: "Month", render: (m) => monthName(m.month) },
            { key: "sales", label: "Sales", align: "right" },
            { key: "gross", label: "Sold for", align: "right", render: (m) => money(m.gross, false) },
            { key: "fees", label: "Fees earned", align: "right", render: (m) => money(m.fees) },
            { key: "charged", label: "Fees collected", align: "right", render: (m) => money(m.charged) },
          ]} />
        </Section>
      )}
    </div>
  );
}

// Everything Valuable pays nothing out: buyers pay sellers directly. This shows what each seller is owed and has collected.
export function Payouts() {
  const { data: invoices = [], isLoading } = useAll("Invoice");
  const { sales } = useSales();
  const { keep, toggle } = useReal();
  const rows = useMemo(() => {
    const by = {};
    const row = (e) => (by[e] ||= { id: e, seller: e, sold: 0, notInvoiced: 0, owed: 0, reported: 0, paid: 0 });
    for (const s of sales.filter((x) => keep(x, x.seller_email, x.sold_to_email))) { const r = row(s.seller_email); r.sold++; if (!s.invoice || s.invoice.status === "draft") r.notInvoiced++; }
    for (const i of invoices.filter((x) => keep(x, x.seller_email, x.buyer_email))) {
      const r = row(i.seller_email); const t = Number(i.total_amount || 0);
      if (i.status === "sent") r.owed += t; else if (i.status === "payment_reported") r.reported += t; else if (i.status === "paid") r.paid += t;
    }
    return Object.values(by).sort((a, b) => b.owed - a.owed);
  }, [sales, invoices, keep]);
  return (
    <div className="space-y-6">
      <p className="max-w-2xl rounded-xl border border-border bg-white p-4 text-sm">
        Everything Valuable doesn't hold the price of an item, so there's nothing to pay out. Buyers pay each seller directly on the seller's invoice. This page shows where each seller stands, so you can see who is waiting on money and who hasn't invoiced their buyers.
      </p>
      <div className="flex justify-end">{toggle}</div>
      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : (
        <Table rows={rows} empty="No sellers with sales yet." columns={[
          { key: "seller", label: "Seller", render: (r) => <Link to={`/seller/profile?seller=${encodeURIComponent(r.seller)}`} target="_blank" className={linkClass}>{r.seller}</Link> },
          { key: "sold", label: "Items sold", align: "right" },
          { key: "notInvoiced", label: "Not invoiced", align: "right", render: (r) => r.notInvoiced ? <span className="font-medium text-amber-700">{r.notInvoiced}</span> : 0 },
          { key: "owed", label: "Buyers owe", align: "right", render: (r) => money(r.owed) },
          { key: "reported", label: "Buyer says paid", align: "right", render: (r) => money(r.reported) },
          { key: "paid", label: "Collected", align: "right", render: (r) => money(r.paid) },
        ]} />
      )}
    </div>
  );
}
