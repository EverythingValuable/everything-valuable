// A phone showing an item on the PRI$OMETER, drawn in the site's own styles so it always matches the site.
// It uses a real item's photo and title; the prices are sample figures and say so.
import React, { useEffect, useState } from "react";
import { thumb } from "@/lib/utils";

const money = (n) => `$${Math.floor(n).toLocaleString("en-US")}`;

export default function PhonePreview({ item }) {
  const asking = Number(item?.prisometer_start_price) || 3200;
  const bid = Math.max(50, Math.round((asking * 0.45) / 50) * 50);
  const start = asking * 0.9;
  // The price ticks down a little, then starts over, so the idea reads at a glance
  const [price, setPrice] = useState(start);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setPrice((p) => (p - asking * 0.0006 < start * 0.96 ? start : p - asking * 0.0006)), 900);
    return () => clearInterval(t);
  }, [asking, start]);

  return (
    <figure className="mx-auto w-full max-w-[300px]">
      <div className="rounded-[44px] border border-neutral-300 bg-neutral-900 p-2.5 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.35)]">
        <div className="overflow-hidden rounded-[34px] bg-white">
          <div className="flex items-center justify-center border-b border-neutral-200 px-4 py-3">
            <img src="/media/site/3a2676053_LOGOEV.png" alt="" className="h-4 w-auto" />
          </div>
          <div className="relative aspect-[5/4] bg-[#f4f3f1]">
            {item?.images?.[0] && <img src={thumb(item.images[0], 600)} alt="" className="absolute inset-0 h-full w-full object-contain p-5 mix-blend-multiply" />}
          </div>
          <div className="space-y-3 px-4 pb-5 pt-4 text-left">
            <p className="flex items-center gap-1.5 text-[11px] text-neutral-600"><span className="h-1.5 w-1.5 rounded-full bg-brand" />PRI$OMETER · the price is dropping</p>
            <p className="line-clamp-2 font-serif text-[17px] leading-snug text-neutral-900">{item?.title || "Art glass table lamp, circa 1900"}</p>
            <div className="flex items-end justify-between border-t border-neutral-200 pt-3">
              <div>
                <p className="text-[10px] text-neutral-500">Current price</p>
                <p className="text-2xl font-semibold tabular-nums text-neutral-900" aria-live="off">{money(price)}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-neutral-500">High bid</p>
                <p className="text-base font-semibold tabular-nums text-neutral-900">{money(bid)}</p>
              </div>
            </div>
            <div className="flex h-10 items-center justify-center rounded-full bg-neutral-900 text-[13px] font-medium text-white">Make It Mine at {money(price)}</div>
            <div className="flex h-10 items-center justify-center rounded-full border border-neutral-900 text-[13px] font-medium text-neutral-900">Place a bid</div>
          </div>
        </div>
      </div>
      <figcaption className="mt-4 text-center text-xs text-neutral-500">An item on the PRI$OMETER. Sample prices.</figcaption>
    </figure>
  );
}
