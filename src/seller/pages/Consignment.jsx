import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Btn, Card, Empty, Field, INPUT, Notice, PageHeader, Spinner, StatusChip } from "../ui";
import { useConsignors, useInvoices, useItems, useRefresh } from "../data";
import { LIVE, money, num, itemNo } from "../lib";

const initials = (name) => String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

export default function Consignment() {
  const { data: consignors = [], isLoading } = useConsignors();
  const { data: items = [] } = useItems();
  const { data: invoices = [] } = useInvoices();
  const refresh = useRefresh();
  const [q, setQ] = useState("");
  const [pick, setPick] = useState(null);
  const [edit, setEdit] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  if (isLoading) return <Spinner />;

  const lotsOf = (c) => items.filter((i) => i.consignor_id === c.id || (!i.consignor_id && i.consignor_name && i.consignor_name === c.name));
  const rate = (c, i) => (i.consignor_commission_percent ?? c.default_commission_percent ?? 0) / 100;
  const paidBuyer = (i) => invoices.some((v) => v.item_id === i.id && ["paid", "shipped", "delivered"].includes(v.status));
  const owedLots = (c) => lotsOf(c).filter((i) => i.status === "sold" && !i.consignor_paid_at);
  const owed = (c) => owedLots(c).reduce((a, i) => a + (i.sold_price || 0) * (1 - rate(c, i)), 0);

  const needle = q.trim().toLowerCase();
  const list = consignors.filter((c) => !needle || `${c.name} ${c.email || ""}`.toLowerCase().includes(needle));
  const current = consignors.find((c) => c.id === pick) || list[0];

  const recordPayout = async (c) => {
    const due = owedLots(c).filter(paidBuyer);
    if (!due.length) { setMsg({ tone: "amber", text: "Nothing to pay out yet: payouts cover items whose buyer has paid." }); return; }
    const total = due.reduce((a, i) => a + (i.sold_price || 0) * (1 - rate(c, i)), 0);
    if (!window.confirm(`Record a payout of ${money(total)} to ${c.name} for ${due.length} ${due.length === 1 ? "item" : "items"}?`)) return;
    setBusy(true);
    const at = new Date().toISOString();
    for (const i of due) await base44.entities.Item.update(i.id, { consignor_paid_at: at, consignor_payout_amount: Math.round((i.sold_price || 0) * (1 - rate(c, i)) * 100) / 100 });
    await refresh("seller-items");
    setBusy(false);
    setMsg({ tone: "green", text: `Recorded ${money(total)} paid to ${c.name}.` });
  };

  const statement = (c) => {
    const rows = [["Item", "Title", "Status", "Sold for", "Commission %", "Commission", "Consignor gets", "Buyer paid", "Paid out"]];
    for (const i of lotsOf(c)) {
      const r = rate(c, i), sold = i.status === "sold" ? i.sold_price || 0 : 0;
      rows.push([i.lot_number || "", i.title, i.status, sold || "", Math.round(r * 100), sold ? Math.round(sold * r * 100) / 100 : "", sold ? Math.round(sold * (1 - r) * 100) / 100 : "", paidBuyer(i) ? "Yes" : "No", i.consignor_paid_at ? i.consignor_paid_at.slice(0, 10) : ""]);
    }
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `${c.name.replace(/[^a-z0-9]+/gi, "-")}-statement.csv`;
    a.click();
  };

  return (
    <>
      <PageHeader title="Consignment" sub="Who you’re selling for, what sold, and what you owe them." actions={<Btn variant="dark" onClick={() => setEdit({})}>Add a consignor</Btn>} />
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      {consignors.length === 0 ? (
        <Card><Empty title="No consignors yet" text="Add the people and estates you sell for. Then pick them on an item, or assign many items at once from Inventory." action={<Btn variant="dark" onClick={() => setEdit({})}>Add a consignor</Btn>} /></Card>
      ) : (
        <div className="flex flex-wrap items-start gap-6">
          <Card className="flex min-w-0 flex-[1_1_300px] flex-col overflow-hidden">
            <label className="m-4 flex h-9 items-center gap-2 rounded-[10px] border border-[#e4e1d8] px-3 text-sm text-[#6b6b6b]">
              <Search className="h-4 w-4" aria-hidden="true" />
              <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a consignor" placeholder="Find a consignor" className="min-w-0 flex-1 border-0 bg-transparent text-[#171717] outline-none" />
            </label>
            <ul className="m-0 list-none border-t border-[#eeebe3] p-0">
              {list.map((c) => {
                const o = owed(c), n = lotsOf(c).length;
                return (
                  <li key={c.id}>
                    <button type="button" onClick={() => setPick(c.id)} aria-current={current?.id === c.id ? "true" : undefined}
                      className={cn("flex w-full items-center gap-3 border-b border-[#eeebe3] px-4 py-3 text-left", current?.id === c.id ? "bg-[#f5f5f4]" : "hover:bg-[#faf9f6]")}>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ece9e4] text-xs font-semibold">{initials(c.name)}</span>
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{c.name}</span><span className="block truncate text-xs text-[#6b6b6b]">{n} {n === 1 ? "item" : "items"}{c.default_commission_percent != null ? ` · ${c.default_commission_percent}%` : ""}</span></span>
                      <span className={cn("text-[13px] tabular-nums", o > 0 ? "font-semibold" : "text-[#6b6b6b]")}>{o > 0 ? money(o) : "Paid up"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>

          {current && (() => {
            const lots = lotsOf(current);
            const due = owedLots(current);
            const sum = (f) => due.reduce((a, i) => a + f(i), 0);
            return (
              <Card className="flex min-w-0 flex-[999_1_560px] flex-col gap-5 p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="m-0 text-xl font-semibold">{current.name}</h2>
                    <p className="m-0 mt-1 text-[13px] text-[#6b6b6b]">{[current.email, current.phone, current.default_commission_percent != null ? `${current.default_commission_percent}% commission` : null].filter(Boolean).join(" · ")}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Btn size="sm" onClick={() => setEdit(current)}>Edit</Btn>
                    <Btn size="sm" onClick={() => statement(current)}>Download statement</Btn>
                    <Btn size="sm" variant="dark" disabled={busy} onClick={() => recordPayout(current)}>Record a payout</Btn>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {[["Live", lots.filter((i) => LIVE.includes(i.status)).length], ["Sold", lots.filter((i) => i.status === "sold").length], ["You owe", money(owed(current)) || "$0"]].map(([l, v]) => (
                    <div key={l} className="rounded-[10px] bg-[#faf9f6] px-4 py-3"><p className="m-0 text-xs text-[#6b6b6b]">{l}</p><p className="m-0 mt-0.5 text-xl font-semibold tabular-nums">{v}</p></div>
                  ))}
                </div>
                <div>
                  <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="m-0 text-sm font-semibold">Sold, not yet paid out</h3>
                    <span className="text-xs text-[#6b6b6b]">Pay out once the buyer’s invoice is paid</span>
                  </div>
                  {due.length === 0 ? <p className="m-0 text-sm text-[#6b6b6b]">Nothing owed right now.</p> : (
                    <div className="overflow-x-auto rounded-[10px] border border-[#eeebe3]">
                      <table className="w-full min-w-[560px] text-sm">
                        <thead><tr className="bg-[#faf9f6] text-left text-xs text-[#6b6b6b]">
                          <th scope="col" className="px-4 py-2.5 font-semibold">Item</th><th scope="col" className="px-3 py-2.5 text-right font-semibold">Sold for</th>
                          <th scope="col" className="px-3 py-2.5 text-right font-semibold">Commission</th><th scope="col" className="px-3 py-2.5 text-right font-semibold">Consignor gets</th>
                          <th scope="col" className="px-4 py-2.5 font-semibold">Buyer paid</th>
                        </tr></thead>
                        <tbody>
                          {due.map((i) => (
                            <tr key={i.id} className="border-t border-[#eeebe3]">
                              <th scope="row" className="px-4 py-2.5 text-left font-medium">{i.title} <span className="font-normal text-[#6b6b6b]">{itemNo(i)}</span></th>
                              <td className="px-3 py-2.5 text-right tabular-nums">{money(i.sold_price)}</td>
                              <td className="px-3 py-2.5 text-right tabular-nums">{money((i.sold_price || 0) * rate(current, i))}</td>
                              <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{money((i.sold_price || 0) * (1 - rate(current, i)))}</td>
                              <td className="px-4 py-2.5"><span className={cn("rounded-md px-2 py-[3px] text-xs font-medium", paidBuyer(i) ? "bg-[#e9f6ee] text-[#1d6b3d]" : "bg-[#f5f5f4] text-[#404040]")}>{paidBuyer(i) ? "Paid" : "Not yet"}</span></td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot><tr className="border-t border-[#e4e1d8] font-semibold">
                          <th scope="row" className="px-4 py-2.5 text-left">Total</th>
                          <td className="px-3 py-2.5 text-right tabular-nums">{money(sum((i) => i.sold_price || 0))}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{money(sum((i) => (i.sold_price || 0) * rate(current, i)))}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{money(sum((i) => (i.sold_price || 0) * (1 - rate(current, i))))}</td><td />
                        </tr></tfoot>
                      </table>
                    </div>
                  )}
                </div>
                {lots.filter((i) => i.status !== "sold").length > 0 && (
                  <div>
                    <h3 className="m-0 mb-2 text-sm font-semibold">Their other items</h3>
                    <ul className="m-0 flex list-none flex-col gap-1 p-0">
                      {lots.filter((i) => i.status !== "sold").slice(0, 12).map((i) => (
                        <li key={i.id} className="flex items-center gap-3 text-sm"><Link to={`/seller/item/${i.id}`} className="min-w-0 flex-1 truncate hover:underline">{i.title}</Link><StatusChip status={i.status} /></li>
                      ))}
                    </ul>
                  </div>
                )}
              </Card>
            );
          })()}
        </div>
      )}

      {edit && <ConsignorDialog consignor={edit} onClose={() => setEdit(null)} onSaved={(c) => { setEdit(null); setPick(c.id); refresh("seller-consignors"); }} />}
    </>
  );
}

function ConsignorDialog({ consignor, onClose, onSaved }) {
  const [f, setF] = useState({ name: consignor.name || "", email: consignor.email || "", phone: consignor.phone || "", default_commission_percent: consignor.default_commission_percent ?? "", notes: consignor.notes || "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!f.name.trim()) { setErr("Add a name."); return; }
    setBusy(true);
    try {
      const body = { ...f, name: f.name.trim(), default_commission_percent: f.default_commission_percent === "" ? null : num(f.default_commission_percent) };
      const c = consignor.id ? await base44.entities.Consignor.update(consignor.id, body) : await base44.entities.Consignor.create({ ...body, status: "active" });
      onSaved(c);
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md rounded-[14px] font-sans">
        <DialogHeader>
          <DialogTitle className="font-sans text-lg font-semibold">{consignor.id ? "Edit consignor" : "Add a consignor"}</DialogTitle>
          <DialogDescription className="text-[13px] text-[#6b6b6b]">Only you see this. Buyers never see who consigned an item.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3.5">
          <Field label="Name"><input className={INPUT} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Email" optional><input className={INPUT} type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
            <Field label="Phone" optional><input className={INPUT} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
          </div>
          <Field label="Your commission (%)"><input className={INPUT} inputMode="numeric" value={f.default_commission_percent} onChange={(e) => setF({ ...f, default_commission_percent: e.target.value.replace(/[^0-9.]/g, "") })} placeholder="25" /></Field>
          <Field label="Notes" optional><input className={INPUT} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
          {err && <Notice tone="red">{err}</Notice>}
          <div className="flex justify-end gap-2"><Btn size="sm" onClick={onClose}>Cancel</Btn><Btn size="sm" variant="dark" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</Btn></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
