import React, { useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Btn, Card, Notice, PageHeader, Spinner, Thumb } from "../ui";
import { useInvoices, useItems, useRefresh } from "../data";
import { dueLabel, feeHeld, fees, howSold, money, saleCancelled, itemNo } from "../lib";

const INVOICE_TONE = {
  draft: "bg-[#f5f5f4] text-[#404040]",
  pending: "bg-[#f5f5f4] text-[#404040]",
  sent: "bg-[#eef2ff] text-[#3730a3]",
  paid: "bg-[#e9f6ee] text-[#1d6b3d]",
  shipped: "bg-[#e9f6ee] text-[#1d6b3d]",
  delivered: "bg-[#e9f6ee] text-[#1d6b3d]",
};
const INVOICE_LABEL = { draft: "Draft", pending: "Draft", sent: "Sent", paid: "Paid", shipped: "Shipped", delivered: "Delivered", disputed: "Disputed" };

export default function Results() {
  const { data: items = [], isLoading } = useItems();
  const { data: invoices = [] } = useInvoices();
  const refresh = useRefresh();
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState(null);
  const [open, setOpen] = useState(null);

  if (isLoading) return <Spinner />;

  const offers = items.filter((i) => i.status === "pending_review");
  const sold = items.filter((i) => i.status === "sold").sort((a, b) => String(b.updated_date).localeCompare(String(a.updated_date)));
  const unsold = items.filter((i) => i.status === "unsold" && !i.returned_to_consignor_at);
  const invoiceFor = (item) => invoices.find((v) => v.item_id === item.id && v.item_price > 0);
  const drafts = sold.filter((i) => !feeHeld(i)).map(invoiceFor).filter((v) => v && ["draft", "pending"].includes(v.status));
  const held = sold.filter(feeHeld);
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const soldMonth = sold.filter((i) => new Date(i.updated_date) >= monthStart);

  const decide = async (item, action) => {
    const amount = item.pending_offer_amount || item.highest_bid;
    if (action === "decline" && !window.confirm(`Decline the offer of ${money(amount)} on “${item.title}”? The lot ends without a sale.`)) return;
    setBusy(item.id + action); setMsg(null);
    try {
      await base44.functions.invoke("decideOffer", { itemId: item.id, action });
      setMsg({ tone: "green", text: action === "accept" ? `Sold “${item.title}” for ${money(amount)}. Its invoice is ready to send below.` : `Declined. “${item.title}” is under Didn’t sell, ready to relist.` });
      await refresh("seller-items", "seller-invoices");
    } catch (e) { setMsg({ tone: "red", text: e.response?.data?.error || e.message }); }
    setBusy(null);
  };

  const send = async (list) => {
    setBusy("send"); setMsg(null);
    let ok = 0; const bad = [];
    for (const inv of list) {
      try { await base44.functions.invoke("sendInvoiceEmail", { invoiceId: inv.id }); ok++; } catch (e) { bad.push(e.response?.data?.error || e.message); }
    }
    setMsg({ tone: bad.length ? "amber" : "green", text: `${ok} ${ok === 1 ? "invoice" : "invoices"} sent.${bad.length ? ` ${bad.length} not sent: ${bad[0]}` : ""}` });
    await refresh("seller-invoices");
    setBusy(null);
  };

  const createInvoice = async (item) => {
    setBusy(item.id + "inv");
    const f = fees(item.sold_price || 0);
    try {
      const me = await base44.auth.me();
      await base44.entities.Invoice.create({
        item_id: item.id, item_title: item.title, buyer_email: item.sold_to_email, seller_email: me.email,
        item_price: item.sold_price, service_fee: f.fee, fee_credit: f.credit, total_amount: f.receive,
        purchase_method: item.sold_via || "manual", status: "draft",
      });
      await refresh("seller-invoices");
    } catch (e) { setMsg({ tone: "red", text: e.message }); }
    setBusy(null);
  };

  const markPaid = async (inv) => {
    setBusy(inv.id);
    try { await base44.entities.Invoice.update(inv.id, { status: "paid", paid_at: new Date().toISOString() }); await refresh("seller-invoices"); }
    catch (e) { setMsg({ tone: "red", text: e.message }); }
    setBusy(null);
    setOpen(null);
  };

  const returnLot = async (item) => {
    if (!window.confirm(`Mark “${item.title}” as returned to ${item.consignor_name}? It leaves this list.`)) return;
    setBusy(item.id + "ret");
    try { await base44.entities.Item.update(item.id, { returned_to_consignor_at: new Date().toISOString() }); await refresh("seller-items"); }
    catch (e) { setMsg({ tone: "red", text: e.message }); }
    setBusy(null);
  };

  return (
    <>
      <PageHeader title="Results" sub="Offers to decide, what sold and what didn’t." />
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      <section aria-labelledby="offers" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="offers" className="m-0 text-lg font-semibold">Offers under your reserve</h2>
          <span className="text-[13px] text-[#6b6b6b]">{offers.length ? `${offers.length} waiting on you` : "None right now"}</span>
        </div>
        {offers.length === 0 ? (
          <Card className="px-5 py-5 text-sm text-[#6b6b6b]">When the best offer at the end is under your reserve, it waits here. Nothing sells under your reserve unless you accept.</Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {offers.map((item) => {
              const amount = item.pending_offer_amount || item.highest_bid || 0;
              const pct = item.reserve_price ? Math.round((amount / item.reserve_price) * 100) : null;
              return (
                <Card key={item.id} className="flex flex-col gap-4 p-5">
                  <div className="flex items-center gap-3">
                    <Thumb item={item} size={52} />
                    <div className="min-w-0">
                      <p className="m-0 text-xs text-[#6b6b6b]">{[itemNo(item), item.pending_offer_via === "make_it_mine" ? "Make It Mine" : "Best bid"].filter(Boolean).join(" · ")}</p>
                      <Link to={`/seller/item/${item.id}`} className="m-0 line-clamp-2 text-[15px] font-semibold text-[#171717] hover:underline">{item.title}</Link>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 rounded-[10px] bg-[#fafaf9] px-4 py-3">
                    <div><p className="m-0 text-xs text-[#6b6b6b]">Highest offer</p><p className="m-0 mt-0.5 text-xl font-semibold tabular-nums">{money(amount)}</p></div>
                    <div><p className="m-0 text-xs text-[#6b6b6b]">Your reserve</p><p className="m-0 mt-0.5 text-xl font-semibold tabular-nums text-[#525252]">{money(item.reserve_price)}</p></div>
                  </div>
                  <p className="m-0 text-[13px] text-[#525252]">{pct ? `${pct}% of your reserve. ` : ""}Accept and it’s sold to that buyer, with an invoice ready to send.</p>
                  <div className="mt-auto flex gap-2">
                    <Btn variant="dark" size="sm" className="flex-1" disabled={!!busy} onClick={() => decide(item, "accept")}>{busy === item.id + "accept" ? "Accepting…" : `Accept ${money(amount)}`}</Btn>
                    <Btn size="sm" className="flex-1" disabled={!!busy} onClick={() => decide(item, "decline")}>Decline</Btn>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <Card id="sold" aria-labelledby="sold-h" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="flex flex-wrap items-baseline gap-3">
            <h2 id="sold-h" className="m-0 text-base font-semibold">Sold</h2>
            <span className="text-[13px] text-[#6b6b6b]">{sold.length} {sold.length === 1 ? "lot" : "lots"} · {money(soldMonth.reduce((a, i) => a + (i.sold_price || 0), 0)) || "$0"} this month</span>
          </div>
          {drafts.length > 0 && <Btn size="sm" variant="dark" disabled={!!busy} onClick={() => send(drafts)}>{busy === "send" ? "Sending…" : `Send ${drafts.length} draft ${drafts.length === 1 ? "invoice" : "invoices"}`}</Btn>}
        </div>
        {held.length > 0 && (
          <Notice className="mx-5 mb-4">{held.length === 1 ? `The buyer’s card was declined for the service fee on “${held[0].title}”. They have until ${dueLabel(held[0].fee_due_by)} to update it. Hold your invoice: we’ll email you when it’s paid, or if the sale is cancelled and the lot comes back to you.` : `${held.length} buyers’ cards were declined for the service fee. Hold those invoices: each buyer has 48 hours to update their card, and we’ll email you either way.`}</Notice>
        )}
        {sold.length === 0 ? (
          <p className="m-0 border-t border-[#f0efed] px-5 py-6 text-sm text-[#6b6b6b]">Nothing has sold yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-t border-[#f0efed] text-sm">
              <thead>
                <tr className="bg-[#fafaf9] text-left text-xs text-[#6b6b6b]">
                  <th scope="col" className="px-5 py-3 font-semibold">Lot</th>
                  <th scope="col" className="px-3 py-3 text-right font-semibold">Sold for</th>
                  <th scope="col" className="px-3 py-3 font-semibold">How it sold</th>
                  <th scope="col" className="px-3 py-3 text-right font-semibold">You receive</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Invoice</th>
                  <th scope="col" className="px-5 py-3"><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody>
                {sold.map((item) => {
                  const inv = invoiceFor(item);
                  const receive = inv?.total_amount ?? fees(item.sold_price || 0).receive;
                  return (
                    <tr key={item.id} className="border-b border-[#f0efed] last:border-0">
                      <th scope="row" className="px-5 py-3 text-left font-medium">{item.title} <span className="font-normal text-[#6b6b6b]">{itemNo(item)}</span></th>
                      <td className="px-3 py-3 text-right tabular-nums">{money(item.sold_price)}</td>
                      <td className="px-3 py-3 text-[#525252]">{howSold(item)}</td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums">{money(receive)}</td>
                      <td className="px-3 py-3">{feeHeld(item) ? <span className="rounded-md bg-[#fff1e0] px-2 py-[3px] text-xs font-medium text-[#8a4207]">Hold: buyer’s card declined · until {dueLabel(item.fee_due_by)}</span> : inv ? <span className={`rounded-md px-2 py-[3px] text-xs font-medium ${INVOICE_TONE[inv.status] || INVOICE_TONE.draft}`}>{INVOICE_LABEL[inv.status] || inv.status}</span> : <span className="text-xs text-[#6b6b6b]">None yet</span>}</td>
                      <td className="px-5 py-3 text-right">
                        {feeHeld(item) ? <span className="text-xs text-[#6b6b6b]">Waiting on the buyer</span> : !inv ? <button type="button" disabled={!!busy} onClick={() => createInvoice(item)} className="text-[13px] font-semibold hover:underline">Make invoice</button>
                          : ["draft", "pending"].includes(inv.status) ? (
                            <span className="inline-flex gap-3">
                              <button type="button" onClick={() => setOpen({ item, inv })} className="text-[13px] font-medium text-[#525252] hover:underline">View</button>
                              <button type="button" disabled={!!busy} onClick={() => send([inv])} className="text-[13px] font-semibold hover:underline">Send</button>
                            </span>
                          ) : <button type="button" onClick={() => setOpen({ item, inv })} className="text-[13px] font-semibold hover:underline">View</button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="m-0 border-t border-[#f0efed] px-5 py-3 text-xs text-[#6b6b6b]">You receive = sale price minus the half of the buyer’s service fee credited back to them. The buyer pays the full fee up front.</p>
      </Card>

      <Card id="unsold" aria-labelledby="unsold-h" className="overflow-hidden">
        <div className="flex flex-wrap items-baseline gap-3 border-b border-[#f0efed] px-5 py-4">
          <h2 id="unsold-h" className="m-0 text-base font-semibold">Didn’t sell</h2>
          <span className="text-[13px] text-[#6b6b6b]">{unsold.length ? `${unsold.length} ${unsold.length === 1 ? "lot" : "lots"} reached the end without a sale` : "None"}</span>
        </div>
        {unsold.length === 0 ? <p className="m-0 px-5 py-6 text-sm text-[#6b6b6b]">Lots that end without a sale wait here, ready to relist with new prices.</p> : (
          <ul className="m-0 list-none p-0">
            {unsold.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-3 border-b border-[#f0efed] px-5 py-3 last:border-0">
                <Thumb item={item} size={40} />
                <span className="min-w-0 flex-1 text-sm font-medium">{item.title} <span className={`block text-xs font-normal ${saleCancelled(item) ? "text-[#8a4207]" : "text-[#6b6b6b]"}`}>{[itemNo(item), saleCancelled(item) ? "Sale cancelled: the buyer didn’t pay the fee within 48 hours" : item.prisometer_start_price ? `PRI$OMETER was ${money(item.prisometer_start_price)}` : null].filter(Boolean).join(" · ")}</span></span>
                <Btn size="sm" variant="dark" to={`/seller/item/${item.id}?relist=1`}>Relist with new prices</Btn>
                {item.consignor_name && <Btn size="sm" disabled={!!busy} onClick={() => returnLot(item)}>Return to consignor</Btn>}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {open && (
        <Dialog open onOpenChange={(o) => !o && setOpen(null)}>
          <DialogContent className="max-w-md rounded-[14px] font-sans">
            <DialogHeader>
              <DialogTitle className="font-sans text-lg font-semibold">Invoice</DialogTitle>
              <DialogDescription className="text-[13px] text-[#6b6b6b]">{open.item.title}</DialogDescription>
            </DialogHeader>
            <dl className="m-0 grid grid-cols-[1fr_auto] gap-y-2 text-sm">
              <dt className="text-[#525252]">Buyer</dt><dd className="m-0 font-medium">{open.inv.buyer_name || open.inv.buyer_email}</dd>
              <dt className="text-[#525252]">Sale price</dt><dd className="m-0 tabular-nums">{money(open.inv.item_price)}</dd>
              <dt className="text-[#525252]">Credit for the fee they paid</dt><dd className="m-0 tabular-nums">−{money(open.inv.fee_credit)}</dd>
              <dt className="border-t border-[#f0efed] pt-2 font-semibold">Buyer owes you</dt><dd className="m-0 border-t border-[#f0efed] pt-2 font-semibold tabular-nums">{money(open.inv.total_amount)}</dd>
            </dl>
            <p className="m-0 text-xs text-[#6b6b6b]">The buyer already paid Everything Valuable a {money(open.inv.service_fee)} service fee. Payment instructions come from your Account settings.</p>
            <div className="flex justify-end gap-2">
              {["draft", "pending"].includes(open.inv.status) && <Btn size="sm" variant="dark" disabled={!!busy} onClick={() => { send([open.inv]); setOpen(null); }}>Send to buyer</Btn>}
              {open.inv.status === "sent" && <Btn size="sm" variant="dark" disabled={!!busy} onClick={() => markPaid(open.inv)}>Mark as paid</Btn>}
              <Btn size="sm" onClick={() => setOpen(null)}>Close</Btn>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
