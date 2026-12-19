import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Card, PageHeader, Pills, Spinner, Stat } from "../ui";
import { useItems } from "../data";
import { LIVE, howSold, money } from "../lib";

const RANGES = [["30", "30 days"], ["90", "90 days"], ["year", "This year"], ["all", "All time"]];

export default function Analytics() {
  const { data: items = [], isLoading } = useItems();
  const [range, setRange] = useState("90");
  if (isLoading) return <Spinner />;

  const since = range === "all" ? 0 : range === "year" ? new Date(new Date().getFullYear(), 0, 1).getTime() : Date.now() - Number(range) * 864e5;
  const inRange = (i) => new Date(i.updated_date || i.created_date).getTime() >= since;
  const sold = items.filter((i) => i.status === "sold" && inRange(i));
  const finished = items.filter((i) => ["sold", "unsold"].includes(i.status) && inRange(i));
  const total = sold.reduce((a, i) => a + (i.sold_price || 0), 0);
  const withReserve = sold.filter((i) => i.reserve_price > 0);
  const vsReserve = withReserve.length ? Math.round((withReserve.reduce((a, i) => a + i.sold_price / i.reserve_price, 0) / withReserve.length) * 100) : null;
  const views = items.reduce((a, i) => a + (i.view_count || 0), 0);
  const saves = items.reduce((a, i) => a + (i.watcher_count || 0), 0);
  const bids = items.reduce((a, i) => a + (i.bid_count || 0), 0);

  const ways = ["Preview bid", "Make It Mine", "PRI$OMETER", "Accepted offer"].map((w) => [w, sold.filter((i) => howSold(i) === w).length]);
  const maxWay = Math.max(1, ...ways.map(([, n]) => n));

  const sales = new Map();
  for (const i of items) {
    const key = i.sale_ref || "single";
    const s = sales.get(key) || { key, title: i.sale_ref ? i.sale_title || "Sale" : "Single listings", lots: 0, sold: 0, total: 0, finished: 0 };
    s.lots++;
    if (i.status === "sold") { s.sold++; s.total += i.sold_price || 0; }
    if (["sold", "unsold"].includes(i.status)) s.finished++;
    sales.set(key, s);
  }
  const watched = items.filter((i) => LIVE.includes(i.status) && (i.watcher_count || 0) > 0).sort((a, b) => b.watcher_count - a.watcher_count).slice(0, 5);

  return (
    <>
      <PageHeader title="Analytics" actions={<Pills label="Time range" value={range} onChange={setRange} options={RANGES} />} />
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Sold" value={money(total) || "$0"} sub={`${sold.length} ${sold.length === 1 ? "item" : "items"}`} />
        <Stat label="Sell-through" value={finished.length ? `${Math.round((sold.length / finished.length) * 100)}%` : "—"} sub="of items that finished" />
        <Stat label="Sold vs. reserve" value={vsReserve ? `${vsReserve}%` : "—"} sub="average sale against the reserve" />
        <Stat label="Views" value={views.toLocaleString("en-US")} sub={`${saves} saves · ${bids} bids, all items`} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="m-0 text-base font-semibold">How items sold</h2><span className="text-xs text-[#6b6b6b]">Items by the phase they sold in</span></div>
          {sold.length === 0 ? <p className="m-0 mt-4 text-sm text-[#6b6b6b]">No sales in this range yet.</p> : (
            <ul className="m-0 mt-4 flex list-none flex-col gap-3 p-0">
              {ways.map(([w, n]) => (
                <li key={w} className="grid grid-cols-[120px_1fr_32px] items-center gap-3 text-sm">
                  <span className="text-[#525252]">{w}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-[#efefef]"><span className="block h-full rounded-full bg-[#171717]" style={{ width: `${(n / maxWay) * 100}%` }} /></span>
                  <span className="text-right font-semibold tabular-nums">{n}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="m-0 text-base font-semibold">Most watched right now</h2>
          {watched.length === 0 ? <p className="m-0 mt-4 text-sm text-[#6b6b6b]">Saves on live items show up here.</p> : (
            <ol className="m-0 mt-3 flex list-none flex-col p-0">
              {watched.map((i, k) => (
                <li key={i.id} className="flex items-center gap-3 border-b border-[#efefef] py-2.5 text-sm last:border-0">
                  <span className="w-5 text-[#6b6b6b] tabular-nums">{k + 1}</span>
                  <Link to={`/seller/item/${i.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">{i.title}</Link>
                  <span className="text-[#525252] tabular-nums">{i.watcher_count} saves</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      <Card className="overflow-hidden">
        <h2 className="m-0 px-5 py-4 text-base font-semibold">By sale</h2>
        {sales.size === 0 ? <p className="m-0 border-t border-[#efefef] px-5 py-6 text-sm text-[#6b6b6b]">Nothing listed yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-t border-[#efefef] text-sm">
              <thead><tr className="bg-[#fafafa] text-left text-xs text-[#6b6b6b]">
                <th scope="col" className="px-5 py-3 font-semibold">Sale</th><th scope="col" className="px-3 py-3 text-right font-semibold">Items</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">Sold</th><th scope="col" className="px-3 py-3 text-right font-semibold">Total</th>
                <th scope="col" className="px-5 py-3 text-right font-semibold">Sell-through</th>
              </tr></thead>
              <tbody>
                {[...sales.values()].map((s) => (
                  <tr key={s.key} className="border-t border-[#efefef]">
                    <th scope="row" className="px-5 py-3 text-left font-medium">{s.title}</th>
                    <td className="px-3 py-3 text-right tabular-nums">{s.lots}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{s.sold}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{money(s.total) || "$0"}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{s.finished ? `${Math.round((s.sold / s.finished) * 100)}%` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
