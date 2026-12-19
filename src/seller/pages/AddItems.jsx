import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Card, PageHeader, Btn } from "../ui";
import { useItems } from "../data";
import { priceProblem, publishProblems } from "../lib";

const Icon = ({ d }) => (
  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#f5f5f4]">
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#171717" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
  </span>
);

export default function AddItems() {
  const navigate = useNavigate();
  const { data: items = [] } = useItems();
  const [url, setUrl] = useState("");

  const drafts = items.filter((i) => i.status === "draft");
  const bySale = new Map();
  for (const d of drafts.filter((d) => d.sale_ref)) {
    const s = bySale.get(d.sale_ref) || { ref: d.sale_ref, title: d.sale_title || "Sale", total: 0, priced: 0, source: d.sale_ref.split(":")[0] };
    s.total++; if (!priceProblem(d)) s.priced++;
    bySale.set(d.sale_ref, s);
  }
  const singles = drafts.filter((d) => !d.sale_ref);
  const unfinished = [...bySale.values()].length + singles.length;

  const find = (e) => {
    e.preventDefault();
    navigate(`/seller/import${url.trim() ? `?url=${encodeURIComponent(url.trim())}` : ""}`);
  };

  return (
    <>
      <PageHeader title="Add items" sub="Pick how you want to bring things in. Every way ends in the same place: your prices, then you publish." />

      <section className="grid gap-4 lg:grid-cols-3">
        <Link to="/seller/item/new" className="group flex flex-col gap-3 rounded-[14px] border border-[#e5e5e5] bg-white p-6 no-underline hover:border-[#c9c6c2]">
          <Icon d={<><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="m21 17-5-5-8 7" /></>} />
          <span className="text-lg font-semibold text-[#171717]">One item</span>
          <span className="text-sm text-[#525252]">Photos, details and prices on one page. Best for a single piece or a few at a time.</span>
          <span className="mt-auto pt-2 text-sm font-semibold text-[#171717] group-hover:underline">Start an item →</span>
        </Link>

        <form onSubmit={find} className="flex flex-col gap-3 rounded-[14px] border border-[#e5e5e5] bg-white p-6">
          <Icon d={<><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>} />
          <span className="text-lg font-semibold">Bring a sale over</span>
          <span className="text-sm text-[#525252]">Paste a LiveAuctioneers catalog link. Items that didn’t sell come over with photos, descriptions and categories. Sold items stay behind.</span>
          <div className="mt-auto flex gap-2 pt-2">
            <input value={url} onChange={(e) => setUrl(e.target.value)} aria-label="LiveAuctioneers catalog link" placeholder="liveauctioneers.com/catalog/…"
              className="h-10 min-w-0 flex-1 rounded-[10px] border border-[#e5e5e5] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#171717]" />
            <Btn variant="dark" type="submit">Find items</Btn>
          </div>
        </form>

        <Link to="/seller/import?from=sheet" className="group flex flex-col gap-3 rounded-[14px] border border-[#e5e5e5] bg-white p-6 no-underline hover:border-[#c9c6c2]">
          <Icon d={<><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M3 15h18M9 3v18" /></>} />
          <span className="text-lg font-semibold text-[#171717]">Bulk upload</span>
          <span className="text-sm text-[#525252]">A spreadsheet from any auction software, saved as CSV. Columns are matched for you, and photo links in the sheet come along.</span>
          <span className="flex flex-wrap gap-1.5 text-xs text-[#525252]"><span className="rounded-md bg-[#f5f5f4] px-2 py-1">CSV from Excel or Sheets</span><span className="rounded-md bg-[#f5f5f4] px-2 py-1">Unsold rows only</span></span>
          <span className="mt-auto pt-2 text-sm font-semibold text-[#171717] group-hover:underline">Upload a file →</span>
        </Link>
      </section>

      {unfinished > 0 && (
        <Card>
          <div className="border-b border-[#efefef] px-5 py-4"><h2 className="m-0 text-base font-semibold">Started, not finished</h2></div>
          <ul className="m-0 list-none p-0">
            {[...bySale.values()].map((s) => (
              <li key={s.ref} className="flex flex-wrap items-center gap-4 border-b border-[#efefef] px-5 py-3.5 last:border-0">
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-sm font-medium">{s.title}</p>
                  <p className="m-0 mt-0.5 text-[13px] text-[#6b6b6b]">{s.source === "liveauctioneers" ? "LiveAuctioneers" : "Spreadsheet"} · {s.total} drafts · {s.priced} priced, {s.total - s.priced} to go</p>
                </div>
                <div className="h-1.5 w-32 overflow-hidden rounded-full bg-[#efefef]" aria-hidden="true"><div className="h-full rounded-full bg-[#171717]" style={{ width: `${Math.round((s.priced / s.total) * 100)}%` }} /></div>
                <Btn size="sm" to={`/seller/inventory?sale=${encodeURIComponent(s.ref)}&status=draft`}>Continue</Btn>
              </li>
            ))}
            {singles.slice(0, 8).map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-4 border-b border-[#efefef] px-5 py-3.5 last:border-0">
                <div className="min-w-0 flex-1">
                  <p className="m-0 truncate text-sm font-medium">{d.title || "Untitled item"}</p>
                  <p className="m-0 mt-0.5 text-[13px] text-[#6b6b6b]">One item · {publishProblems(d).join(", ").toLowerCase() || "ready to publish"}</p>
                </div>
                <Btn size="sm" to={`/seller/item/${d.id}`}>Finish</Btn>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <section className="grid gap-4 md:grid-cols-3">
        {[
          ["Your reserves stay private", "Upload them from your records or type them in. Buyers never see them."],
          ["You set every price", "We show your old estimate for reference and never fill in a price for you."],
          ["Nothing goes live by itself", "Everything waits as a draft until you press Publish."],
        ].map(([t, s]) => (
          <div key={t} className="rounded-[14px] border border-[#e5e5e5] bg-[#fafafa] px-5 py-4">
            <p className="m-0 text-sm font-semibold">{t}</p>
            <p className="m-0 mt-1 text-[13px] text-[#525252]">{s}</p>
          </div>
        ))}
      </section>
    </>
  );
}
