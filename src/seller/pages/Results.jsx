import React, { useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { callFunction } from "@/lib/callFunction";
import { INVOICE_STATUS } from "@/lib/invoiceMath";
import { Btn, Card, Notice, PageHeader, Spinner, Thumb } from "../ui";
import { useInvoices, useItems, useRefresh } from "../data";
import { dueLabel, feeHeld, fees, howSold, money, offerExpired, saleCancelled, itemNo } from "../lib";

const INVOICE_TONE = {
  draft: "bg-[#f5f5f4] text-[#404040]",
  pending: "bg-[#f5f5f4] text-[#404040]",
  sent: "bg-[#eef2ff] text-[#3730a3]",
  payment_reported: "bg-[#fff1e0] text-[#8a4207]",
  paid: "bg-[#e9f6ee] text-[#1d6b3d]",
  shipped: "bg-[#e9f6ee] text-[#1d6b3d]",
  delivered: "bg-[#e9f6ee] text-[#1d6b3d]",
};

export default function Results() {
  const { data: items = [], isLoading } = useItems();
  const { data: invoices = [] } = useInvoices();
  const refresh = useRefresh();
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState(null);

  if (isLoading) return <Spinner />;

  const offers = items.filter((i) => i.status === "pending_review");
  const sold = items.filter((i) => i.status === "sold").sort((a, b) => String(b.updated_date).localeCompare(String(a.updated_date)));
  const unsold = items.filter((i) => i.status === "unsold" && !i.returned_to_consignor_at);
  const invoiceFor = (item) => invoices.find((v) => v.status !== "cancelled" && (v.item_ids || [v.item_id]).includes(item.id));
  const heldIds = new Set(sold.filter(feeHeld).map((i) => i.id));
  const drafts = invoices.filter((v) => v.status === "draft" && !(v.item_ids || [v.item_id]).every((id) => heldIds.has(id)));
  const reported = invoices.filter((v) => v.status === "payment_reported");
  const held = sold.filter(feeHeld);
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const soldMonth = sold.filter((i) => new Date(i.updated_date) >= monthStart);

  const decide = async (item, action) => {
    const amount = item.pending_offer_amount || item.highest_bid;
    if (action === "decline" && !window.confirm(`Decline the offer of ${money(amount)} on “${item.title}”? The item ends without a sale.`)) return;
    setBusy(item.id + action); setMsg(null);
    try {
      await base44.functions.invoke("decideOffer", { itemId: item.id, action });
      setMsg({ tone: "green", text: action === "accept" ? `Sold “${item.title}” for ${money(amount)}. You’ll find it under Sold below.` : `Declined. “${item.title}” is under Didn’t sell, ready to relist.` });
      await refresh("seller-items", "seller-invoices");
    } catch (e) { setMsg({ tone: "red", text: e.response?.data?.error || e.message }); }
    setBusy(null);
  };

  const send = async (list) => {
    setBusy("send"); setMsg(null);
    let ok = 0; const bad = [];
    for (const inv of list) {
      try { await callFunction("invoiceAction", { action: "send", invoiceId: inv.id }); ok++; } catch (e) { bad.push(e.message); }
    }
    setMsg({ tone: bad.length ? "amber" : "green", text: `${ok} ${ok === 1 ? "invoice" : "invoices"} sent.${bad.length ? ` ${bad.length} not sent: ${bad[0]}` : ""}` });
    await refresh("seller-invoices");
    setBusy(null);
  };

  const createInvoice = async (item) => {
    setBusy(item.id + "inv"); setMsg(null);
    try { await callFunction("invoiceAction", { action: "create", itemId: item.id }); await refresh("seller-invoices"); }
    catch (e) { setMsg({ tone: "red", text: e.message }); }
    setBusy(null);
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
      {reported.map((v) => (
        <Notice key={v.id}>{v.bill_to?.name || v.buyer_email} says they sent payment for invoice {v.number}. <Link to={`/seller/invoice/${v.id}`} className="font-semibold underline">Check and confirm</Link></Notice>
      ))}

      <section aria-labelledby="offers" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="offers" className="m-0 text-lg font-semibold">Offers under your reserve</h2>
          <span className="text-[13px] text-[#6b6b6b]">{offers.length ? `${offers.length} waiting on you` : "None right now"}</span>
        </div>
        {offers.length === 0 ? (
          <Card className="px-5 py-5 text-sm text-[#6b6b6b]">When the best offer at the end is under your reserve, it waits here. You have 48 hours to answer. Nothing sells under your reserve unless you accept.</Card>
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
                  <div className="grid grid-cols-2 gap-3 rounded-[10px] bg-[#fafafa] px-4 py-3">
                    <div><p className="m-0 text-xs text-[#6b6b6b]">Highest offer</p><p className="m-0 mt-0.5 text-xl font-semibold tabular-nums">{money(amount)}</p></div>
                    <div><p className="m-0 text-xs text-[#6b6b6b]">Your reserve</p><p className="m-0 mt-0.5 text-xl font-semibold tabular-nums text-[#525252]">{money(item.reserve_price)}</p></div>
                  </div>
                  <p className="m-0 text-[13px] text-[#525252]">{pct ? `${pct}% of your reserve. ` : ""}Accept and it’s sold to that buyer.</p>
                  {item.pending_offer_due_by && <p className="m-0 text-[13px] font-medium text-[#8a4207]">Answer by {dueLabel(item.pending_offer_due_by)}, or the offer ends.</p>}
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
            <span className="text-[13px] text-[#6b6b6b]">{sold.length} {sold.length === 1 ? "item" : "items"} · {money(soldMonth.reduce((a, i) => a + (i.sold_price || 0), 0)) || "$0"} this month</span>
          </div>
          {drafts.length > 0 && <Btn size="sm" variant="dark" disabled={!!busy} onClick={() => send(drafts)}>{busy === "send" ? "Sending…" : `Send ${drafts.length} draft ${drafts.length === 1 ? "invoice" : "invoices"}`}</Btn>}
        </div>
        {held.length > 0 && (
          <Notice className="mx-5 mb-4">{held.length === 1 ? `The buyer’s card was declined for the service fee on “${held[0].title}”. They have until ${dueLabel(held[0].fee_due_by)} to update it. The item stays off your invoices until then. We’ll email you when it’s paid, or if the sale is cancelled and the item comes back to you.` : `${held.length} buyers’ cards were declined for the service fee. Those items stay off your invoices until the fee is paid. Each buyer has 48 hours to update their card, and we’ll email you either way.`}</Notice>
        )}
        {sold.length === 0 ? (
          <p className="m-0 border-t border-[#efefef] px-5 py-6 text-sm text-[#6b6b6b]">Nothing has sold yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-t border-[#efefef] text-sm">
              <thead>
                <tr className="bg-[#fafafa] text-left text-xs text-[#6b6b6b]">
                  <th scope="col" className="px-5 py-3 font-semibold">Item</th>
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
                  const receive = fees(item.sold_price || 0).receive;
                  return (
                    <tr key={item.id} className="border-b border-[#efefef] last:border-0">
                      <th scope="row" className="px-5 py-3 text-left font-medium">{item.title} <span className="font-normal text-[#6b6b6b]">{itemNo(item)}</span></th>
                      <td className="px-3 py-3 text-right tabular-nums">{money(item.sold_price)}</td>
                      <td className="px-3 py-3 text-[#525252]">{howSold(item)}</td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums">{money(receive)}</td>
                      <td className="px-3 py-3">{feeHeld(item) ? <span className="rounded-md bg-[#fff1e0] px-2 py-[3px] text-xs font-medium text-[#8a4207]">Not invoiced yet: buyer’s card declined · until {dueLabel(item.fee_due_by)}</span> : inv ? <span className="inline-flex items-center gap-2"><span className={`rounded-md px-2 py-[3px] text-xs font-medium ${INVOICE_TONE[inv.status] || INVOICE_TONE.draft}`}>{INVOICE_STATUS[inv.status] || inv.status}</span>{inv.number && <span className="text-xs text-[#6b6b6b] tabular-nums">{inv.number}</span>}</span> : <span className="text-xs text-[#6b6b6b]">None yet</span>}</td>
                      <td className="px-5 py-3 text-right">
                        {feeHeld(item) ? <span className="text-xs text-[#6b6b6b]">Waiting on the buyer</span> : !inv ? <button type="button" disabled={!!busy} onClick={() => createInvoice(item)} className="text-[13px] font-semibold hover:underline">Make invoice</button>
                          : <Link to={`/seller/invoice/${inv.id}`} className="text-[13px] font-semibold hover:underline">{["draft", "pending"].includes(inv.status) ? "Open and send" : "Open"}</Link>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="m-0 border-t border-[#efefef] px-5 py-3 text-xs text-[#6b6b6b]">You receive = sale price minus the half of the buyer’s service fee credited back to them. The buyer pays the full fee up front. Several wins by the same buyer go on one invoice. If a buyer’s card is declined for one of them, that item waits and the rest go ahead.</p>
      </Card>

      <Card id="unsold" aria-labelledby="unsold-h" className="overflow-hidden">
        <div className="flex flex-wrap items-baseline gap-3 border-b border-[#efefef] px-5 py-4">
          <h2 id="unsold-h" className="m-0 text-base font-semibold">Didn’t sell</h2>
          <span className="text-[13px] text-[#6b6b6b]">{unsold.length ? `${unsold.length} ${unsold.length === 1 ? "item" : "items"} reached the end without a sale` : "None"}</span>
        </div>
        {unsold.length === 0 ? <p className="m-0 px-5 py-6 text-sm text-[#6b6b6b]">Items that end without a sale wait here, ready to relist with new prices.</p> : (
          <ul className="m-0 list-none p-0">
            {unsold.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-3 border-b border-[#efefef] px-5 py-3 last:border-0">
                <Thumb item={item} size={40} />
                <span className="min-w-0 flex-1 text-sm font-medium">{item.title} <span className={`block text-xs font-normal ${saleCancelled(item) || offerExpired(item) ? "text-[#8a4207]" : "text-[#6b6b6b]"}`}>{[itemNo(item), saleCancelled(item) ? "Sale cancelled: the buyer didn’t pay the fee within 48 hours" : offerExpired(item) ? "The offer ended: no answer within 48 hours" : item.prisometer_start_price ? `PRI$OMETER was ${money(item.prisometer_start_price)}` : null].filter(Boolean).join(" · ")}</span></span>
                <Btn size="sm" variant="dark" to={`/seller/item/${item.id}?relist=1`}>Relist with new prices</Btn>
                {item.consignor_name && <Btn size="sm" disabled={!!busy} onClick={() => returnLot(item)}>Return to consignor</Btn>}
              </li>
            ))}
          </ul>
        )}
      </Card>

    </>
  );
}
