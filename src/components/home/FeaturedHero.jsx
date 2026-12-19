// The welcome: one real lot, large, with what a visitor needs to act on it. It turns through a few lots by itself.
import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { thumb } from "@/lib/utils";
import StageInfo from "@/components/shared/StageInfo";
import { phaseEndsAt } from "@/components/shared/ItemCard";
import { livePriceAt } from "@/lib/prisometer";

const money = (n) => `$${Math.floor(n || 0).toLocaleString("en-US")}`;
const worth = (i) => Number(i.prisometer_start_price || i.opening_bid || 0);

function timeLeft(iso) {
  if (!iso) return "";
  const h = Math.floor((new Date(iso) - Date.now()) / 3600000);
  if (h < 0) return "";
  if (h >= 48) return `${Math.floor(h / 24)} days`;
  if (h >= 1) return `${h} hours`;
  return "under an hour";
}

export function priceLine(item) {
  if (item.status === "prisometer") return ["Current price", livePriceAt(item)];
  if (item.status === "buy_now") return ["Asking price", item.prisometer_start_price];
  if (item.highest_bid > 0) return ["High bid", item.highest_bid];
  return ["Opening bid", item.opening_bid];
}

export default function FeaturedHero({ items }) {
  // The five most valuable lots with a photo
  const picks = useMemo(() => [...items].filter((i) => i.images?.[0]).sort((a, b) => worth(b) - worth(a)).slice(0, 5), [items]);
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || picks.length < 2) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (still) return;
    const t = setInterval(() => setAt((n) => (n + 1) % picks.length), 7000);
    return () => clearInterval(t);
  }, [paused, picks.length]);

  if (!picks.length) {
    return (
      <section className="border-b border-neutral-200">
        <div className="mx-auto max-w-[1600px] px-4 py-20 md:px-10">
          <h1 className="text-4xl md:text-6xl">Art, antiques and jewelry, one item at a time.</h1>
          <p className="mt-4 max-w-xl text-lg text-neutral-600">New items are on their way. <Link to="/how-it-works" className="underline underline-offset-4">See how it works</Link> while you wait.</p>
        </div>
      </section>
    );
  }
  const item = picks[at % picks.length];
  const [label, amount] = priceLine(item);
  const left = timeLeft(phaseEndsAt(item));
  const go = (d) => setAt((n) => (n + d + picks.length) % picks.length);

  return (
    <section className="border-b border-neutral-200" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="mx-auto grid max-w-[1600px] md:grid-cols-2">
        <Link to={`/item/${item.id}`} className="relative block aspect-[4/3] overflow-hidden bg-[#f4f3f1] md:aspect-auto md:min-h-[520px]" aria-label={item.title}>
          <img key={item.id} src={thumb(item.images[0], 1400)} alt="" className="absolute inset-0 h-full w-full animate-in fade-in object-contain p-8 mix-blend-multiply duration-700 md:p-14" />
        </Link>
        <div className="flex flex-col justify-center px-4 py-10 md:px-14 md:py-16">
          <p className="text-sm text-neutral-500">Every item is its own auction. No waiting through a sale.</p>
          <StageInfo status={item.status} live={item.status !== "first_bids"} className="mt-8 text-sm text-neutral-600" />
          <h1 className="mt-2 text-3xl leading-tight md:text-[44px] md:leading-[1.1]">
            <Link to={`/item/${item.id}`} className="hover:underline hover:underline-offset-4">{item.title}</Link>
          </h1>
          <p className="mt-5 text-lg text-neutral-700">
            {label} <span className="font-semibold tabular-nums text-neutral-900">{money(amount)}</span>
            {left && <span className="text-neutral-500"> · {item.status === "first_bids" ? "preview ends" : "Make It Mine ends"} in {left}</span>}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link to={`/item/${item.id}`} className="inline-flex h-12 items-center rounded-full bg-neutral-900 px-8 text-sm font-medium text-white hover:bg-black">View item</Link>
            <Link to="/how-it-works" className="text-sm text-neutral-600 underline underline-offset-4 hover:text-neutral-900">New here? How it works</Link>
          </div>
          {picks.length > 1 && (
            <div className="mt-12 flex items-center gap-3">
              <div className="flex flex-1 gap-2" role="tablist" aria-label="Featured items">
                {picks.map((p, i) => (
                  <button key={p.id} type="button" role="tab" aria-selected={i === at} aria-label={`Item ${i + 1} of ${picks.length}`} onClick={() => setAt(i)} className="h-6 flex-1">
                    <span className={`block h-px w-full ${i === at ? "bg-neutral-900" : "bg-neutral-300"}`} />
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => go(-1)} aria-label="Previous item" className="flex h-10 w-10 items-center justify-center rounded-full border border-neutral-200 hover:border-neutral-900"><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" onClick={() => go(1)} aria-label="Next item" className="flex h-10 w-10 items-center justify-center rounded-full border border-neutral-200 hover:border-neutral-900"><ChevronRight className="h-4 w-4" /></button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
