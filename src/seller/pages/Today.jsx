import React from "react";
import { Link } from "react-router-dom";
import { livePriceAt } from "@/lib/prisometer";
import { Btn, Card, CardHead, PageHeader, Stat, StatusChip, Spinner } from "../ui";
import { useInvoices, useItems, useMe, useMessages, useProfile, threadsOf } from "../data";
import { LIVE, dueLabel, endsLabel, feeHeld, money, priceProblem, publishProblems, saleCancelled, itemNo } from "../lib";

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

export default function Today() {
  const { data: me } = useMe();
  const { data: profile } = useProfile();
  const { data: items = [], isLoading } = useItems();
  const { data: invoices = [] } = useInvoices();
  const { data: messages = [] } = useMessages();

  if (isLoading) return <Spinner />;

  const by = (s) => items.filter((i) => i.status === s);
  const live = items.filter((i) => LIVE.includes(i.status));
  const offers = by("pending_review");
  const threads = threadsOf(messages, me?.email).filter((t) => t.needsReply);
  const mispriced = items.filter((i) => (LIVE.includes(i.status) || i.status === "scheduled") && priceProblem(i));
  const drafts = by("draft");
  const almost = drafts.filter((d) => publishProblems(d).length > 0);
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const soldMonth = by("sold").filter((i) => new Date(i.updated_date || i.created_date) >= monthStart);
  const unpaid = invoices.filter((i) => i.item_price > 0 && ["draft", "pending", "sent", "payment_reported"].includes(i.status));
  const reported = invoices.filter((i) => i.status === "payment_reported");
  const saves = live.reduce((a, i) => a + (i.watcher_count || 0), 0);
  const bids = live.reduce((a, i) => a + (i.bid_count || 0), 0);
  const name = profile?.display_name || me?.full_name || "";
  const titleOf = (id) => items.find((i) => i.id === id)?.title;

  const held = items.filter(feeHeld);
  const cancelled = items.filter(saleCancelled);
  const nextOffer = offers.map((i) => i.pending_offer_due_by).filter(Boolean).sort()[0];
  const needs = [];
  if (held.length) needs.push({ key: "held", urgent: true, title: `${plural(held.length, "buyer")}’s card was declined for the fee`, sub: `${held[0].title}: they have until ${dueLabel(held[0].fee_due_by)}. It stays off your invoices until the fee is paid.`, to: "/seller/results#sold", action: "See sale" });
  if (cancelled.length) needs.push({ key: "cancelled", urgent: true, title: `${plural(cancelled.length, "sale")} cancelled: the buyer didn’t pay the fee`, sub: `${cancelled[0].title} is back with you, ready to relist`, to: "/seller/results#unsold", action: "Relist" });
  if (reported.length) needs.push({ key: "paid", urgent: true, title: `${plural(reported.length, "buyer")} say they paid`, sub: `${reported[0].bill_to?.name || reported[0].buyer_email}, invoice ${reported[0].number}. Check your account, then confirm.`, to: `/seller/invoice/${reported[0].id}`, action: "Confirm" });
  if (offers.length) needs.push({ key: "offers", urgent: true, title: `${plural(offers.length, "offer")} came in under your reserve`, sub: nextOffer ? `Answer by ${dueLabel(nextOffer)}, or the offer ends. Nothing sells under your reserve without you.` : "Accept or decline. Nothing sells under your reserve without you.", to: "/seller/results", action: "Review offers", primary: true });
  if (threads.length) needs.push({ key: "msgs", urgent: true, title: `${plural(threads.length, "buyer")} asked a question`, sub: threads.slice(0, 2).map((t) => titleOf(t.item_id) || "General question").join(" · "), to: "/seller/messages", action: "Reply" });
  if (mispriced.length) needs.push({ key: "prices", urgent: true, title: `${plural(mispriced.length, "item")} ${mispriced.length === 1 ? "has" : "have"} prices out of order`, sub: priceProblem(mispriced[0]), to: "/seller/inventory?attention=1", action: "Fix prices" });
  if (almost.length) needs.push({ key: "drafts", title: `${plural(almost.length, "draft")} ${almost.length === 1 ? "is" : "are"} almost ready`, sub: "Each is missing a photo or a price", to: "/seller/inventory?status=draft", action: "Finish" });

  const order = { prisometer: 0, buy_now: 1, first_bids: 2 };
  const moving = [...live].sort((a, b) => order[a.status] - order[b.status] || (b.bid_count || 0) - (a.bid_count || 0)).slice(0, 6);

  return (
    <>
      <PageHeader
        eyebrow={new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
        title={`${greeting()}${name ? `, ${name}` : ""}`}
        actions={<><Btn to="/seller/inventory">Open inventory</Btn><Btn to="/seller/add" variant="dark">Add items</Btn></>}
      />

      <section aria-label="At a glance" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Live now" value={live.length} sub={`${by("first_bids").length} preview · ${by("buy_now").length} Make It Mine · ${by("prisometer").length} PRI$OMETER`} />
        <Stat label="Needs you" value={offers.length + threads.length + mispriced.length + held.length + cancelled.length} tone={offers.length + threads.length + mispriced.length + held.length + cancelled.length ? "amber" : undefined}
          sub={`${plural(offers.length, "offer")} · ${plural(threads.length, "question")} · ${plural(mispriced.length, "price")}`} />
        <Stat label="Sold this month" value={money(soldMonth.reduce((a, i) => a + (i.sold_price || 0), 0)) || "$0"} sub={`${plural(soldMonth.length, "item")} · ${plural(unpaid.length, "invoice")} unpaid`} />
        <Stat label="Buyer interest" value={saves} sub={`saves on live items · ${plural(bids, "bid")}`} />
      </section>

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-6">
          <Card>
            <CardHead title="Needs you" aside={needs.length ? "Most urgent first" : null} />
            {needs.length === 0 ? (
              <p className="m-0 px-5 py-6 text-sm text-[#6b6b6b]">Nothing needs you right now. New offers, questions and pricing problems show up here.</p>
            ) : (
              <ul className="m-0 list-none p-0">
                {needs.map((n, i) => (
                  <li key={n.key} className={`flex items-center gap-3.5 px-5 py-3.5 ${i < needs.length - 1 ? "border-b border-[#efefef]" : ""}`}>
                    <span className={`h-2 w-2 shrink-0 rounded-full ${n.urgent ? "bg-[#b45309]" : "bg-[#d4d4d4]"}`} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="m-0 text-sm font-medium">{n.title}</p>
                      <p className="m-0 mt-0.5 truncate text-[13px] text-[#6b6b6b]">{n.sub}</p>
                    </div>
                    <Btn to={n.to} size="sm" variant={n.primary ? "dark" : "outline"}>{n.action}</Btn>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4">
              <h2 className="m-0 text-base font-semibold">Moving now</h2>
              {live.length > 0 && <Link to="/seller/inventory?status=live" className="text-[13px] text-[#525252] underline-offset-2 hover:underline">See all live items</Link>}
            </div>
            {moving.length === 0 ? (
              <p className="m-0 border-t border-[#efefef] px-5 py-6 text-sm text-[#6b6b6b]">No items are live yet. Publish a draft or bring a sale over to get started.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] border-t border-[#efefef] text-sm">
                  <thead>
                    <tr className="bg-[#fafafa] text-left text-xs font-semibold text-[#6b6b6b]">
                      <th scope="col" className="w-[44%] px-4 py-3 font-semibold">Item</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Phase</th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">Price</th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">High bid</th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">Ends</th>
                    </tr>
                  </thead>
                  <tbody>
                    {moving.map((i) => (
                      <tr key={i.id} className="border-t border-[#efefef]">
                        <th scope="row" className="px-4 py-3 text-left font-medium">
                          <Link to={`/seller/item/${i.id}`} className="hover:underline">{i.title}</Link> <span className="font-normal text-[#6b6b6b]">{itemNo(i)}</span>
                        </th>
                        <td className="px-4 py-3"><StatusChip status={i.status} /></td>
                        <td className={`px-4 py-3 text-right tabular-nums ${i.status === "first_bids" ? "text-[#767676]" : ""}`}>{money(i.status === "prisometer" ? livePriceAt(i) : i.prisometer_start_price)}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{i.highest_bid > 0 ? money(i.highest_bid) : <span className="text-[#6b6b6b]">None</span>}</td>
                        <td className="px-4 py-3 text-right text-[#6b6b6b]">{endsLabel(i)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-6">
          <Card className="flex flex-col gap-2.5 px-5 py-[18px]">
            <h2 className="m-0 mb-1 text-base font-semibold">Add items</h2>
            {[
              ["/seller/item/new", "One item", "Photos, details and prices on one page"],
              ["/seller/import", "Bring a sale over", "Paste a LiveAuctioneers link. Only unsold items come over."],
              ["/seller/import?from=sheet", "Bulk upload", "A spreadsheet from any auction software"],
            ].map(([to, t, s]) => (
              <Link key={to} to={to} className="flex flex-col gap-0.5 rounded-[10px] border border-[#e5e5e5] px-3.5 py-3 no-underline hover:border-[#d4d4d4] hover:bg-[#fafafa]">
                <span className="text-sm font-semibold text-[#171717]">{t}</span>
                <span className="text-[13px] text-[#6b6b6b]">{s}</span>
              </Link>
            ))}
          </Card>

          <Card className="px-5 py-[18px]">
            <h2 className="m-0 text-base font-semibold">Coming up</h2>
            <dl className="m-0 mt-3.5 grid grid-cols-[minmax(0,1fr)_auto] gap-y-2.5 text-sm">
              <dt className="text-[#525252]">Previews ending in 3 days</dt>
              <dd className="m-0 font-semibold">{plural(by("first_bids").filter((i) => i.first_bids_end && new Date(i.first_bids_end) - Date.now() < 3 * 864e5).length, "item")}</dd>
              <dt className="text-[#525252]">Invoices to send</dt>
              <dd className="m-0 font-semibold">{invoices.filter((i) => i.item_price > 0 && i.status === "draft").length}</dd>
              <dt className="text-[#525252]">Scheduled to start</dt>
              <dd className="m-0 font-semibold">{plural(by("scheduled").length, "item")}</dd>
            </dl>
            <Link to="/seller/analytics" className="mt-3.5 inline-block text-[13px] text-[#525252] underline-offset-2 hover:underline">See analytics</Link>
          </Card>
        </aside>
      </div>
    </>
  );
}
