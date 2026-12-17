import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import ItemCard, { phaseEndsAt } from "@/components/shared/ItemCard";
import { MAIN_CATEGORIES } from "@/lib/categoryConfig";
import { liveItemsQuery } from "@/lib/liveItems";

const PAGE = 12;
const TAB_KEYS = ["fine_art", "decorative_art", "jewelry", "watches_clocks", "furniture"];
const TABS = TAB_KEYS.map(k => MAIN_CATEGORIES.find(c => c.value === k));
const MORE = MAIN_CATEGORIES.filter(c => !TAB_KEYS.includes(c.value));

const PHASES = {
  all: () => true,
  preview: (i) => i.status === "first_bids",
  live: (i) => i.status === "prisometer" || i.status === "buy_now",
};

const SORTS = {
  // Live PRI$OMETER lots first (their end is never shown), then by when the current phase ends
  ending: { label: "Ending soon", fn: (a, b) => endRank(a) - endRank(b) },
  newest: { label: "Newest", fn: (a, b) => new Date(b.created_date || 0) - new Date(a.created_date || 0) },
  price_low: { label: "Price: low to high", fn: (a, b) => priceOf(a) - priceOf(b) },
  price_high: { label: "Price: high to low", fn: (a, b) => priceOf(b) - priceOf(a) },
};

function endRank(i) {
  if (i.status === "prisometer") return 0;
  const end = phaseEndsAt(i);
  return end ? new Date(end).getTime() : 8.64e15;
}

function priceOf(i) {
  if (i.status === "prisometer") return i.current_price || i.prisometer_start_price || 0;
  if (i.status === "buy_now") return i.prisometer_start_price || 0;
  if (i.highest_bid) return i.highest_bid;
  const opening = i.opening_bid > 0 ? [i.opening_bid] : [i.estimated_low, i.prisometer_start_price].filter(v => v > 0);
  return opening.length ? Math.min(...opening) : 0;
}

function PhaseButton({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-9 px-4 rounded-full text-sm font-medium transition-colors whitespace-nowrap ${
        active ? "bg-neutral-900 text-white" : "text-neutral-600 hover:text-neutral-900"
      }`}
    >
      {children}
    </button>
  );
}

export default function DiscoverGrid() {
  const { data: items = [], isLoading } = useQuery(liveItemsQuery);
  const [phase, setPhase] = useState("all");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState("ending");
  const [shown, setShown] = useState(PAGE);

  const lots = useMemo(() => items
    .filter(PHASES[phase])
    .filter(i => category === "all" || i.category === category)
    .sort(SORTS[sort].fn), [items, phase, category, sort]);

  const pick = (fn) => (v) => { fn(v); setShown(PAGE); };
  const moreActive = MORE.find(c => c.value === category);
  const browseLink = `/browse?${new URLSearchParams({
    ...(category !== "all" ? { category } : {}),
    ...(phase === "preview" ? { status: "first_bids" } : phase === "live" ? { status: "prisometer" } : {}),
  })}`;

  const tabClass = (active) =>
    `relative pb-3 text-[15px] whitespace-nowrap transition-colors ${
      active ? "text-neutral-900 font-semibold after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-neutral-900" : "text-neutral-500 hover:text-neutral-900"
    }`;

  return (
    <section className="pb-14 md:pb-20">
      <div className="max-w-screen-2xl mx-auto px-4 md:px-6">

        {/* Title, count, phase */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex items-baseline gap-3">
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-neutral-900">Discover</h2>
            {!isLoading && <span className="text-lg text-neutral-400 tabular-nums">{lots.length} {lots.length === 1 ? "lot" : "lots"}</span>}
          </div>
          <div className="flex items-center gap-1">
            <PhaseButton active={phase === "all"} onClick={() => pick(setPhase)("all")}>All lots</PhaseButton>
            <PhaseButton active={phase === "preview"} onClick={() => pick(setPhase)("preview")}>Preview</PhaseButton>
            <span className="mx-1 h-5 w-px bg-neutral-300" aria-hidden />
            <PhaseButton active={phase === "live"} onClick={() => pick(setPhase)("live")}>
              <span className="inline-flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${phase === "live" ? "bg-white" : "bg-primary"}`} />
                Live now
              </span>
            </PhaseButton>
          </div>
        </div>

        {/* Categories, filters, sort */}
        <div className="mt-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b border-neutral-200">
          <nav aria-label="Categories" className="flex items-end gap-6 md:gap-8 overflow-x-auto scrollbar-hide -mb-px">
            <button type="button" className={tabClass(category === "all")} onClick={() => pick(setCategory)("all")}>All categories</button>
            {TABS.map(c => (
              <button key={c.value} type="button" className={tabClass(category === c.value)} onClick={() => pick(setCategory)(c.value)}>
                {c.label}
              </button>
            ))}
            <DropdownMenu>
              <DropdownMenuTrigger className={`${tabClass(!!moreActive)} inline-flex items-center gap-1 outline-none`}>
                {moreActive ? moreActive.label : "More"} <ChevronDown className="w-4 h-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {MORE.map(c => (
                  <DropdownMenuItem key={c.value} onClick={() => pick(setCategory)(c.value)}>{c.label}</DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>

          <div className="flex items-center gap-2 pb-3">
            <Link
              to={browseLink}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-4 text-sm font-medium text-neutral-800 hover:border-neutral-400 transition-colors"
            >
              <SlidersHorizontal className="w-4 h-4" /> Filters
            </Link>
            <DropdownMenu>
              <DropdownMenuTrigger className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-4 text-sm font-medium text-neutral-800 hover:border-neutral-400 transition-colors outline-none">
                {SORTS[sort].label} <ChevronDown className="w-4 h-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {Object.entries(SORTS).map(([k, s]) => (
                  <DropdownMenuItem key={k} onClick={() => pick(setSort)(k)}>{s.label}</DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Lots */}
        <div className="mt-6 md:mt-8">
          {isLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-5">
              {Array(8).fill(0).map((_, i) => (
                <div key={i} className="rounded-xl border border-neutral-200/80 bg-white p-3 space-y-3 animate-pulse">
                  <div className="aspect-square rounded-lg bg-neutral-100" />
                  <div className="h-4 w-3/4 bg-neutral-100 rounded" />
                  <div className="h-3 w-1/2 bg-neutral-100 rounded" />
                  <div className="h-6 w-1/3 bg-neutral-100 rounded" />
                </div>
              ))}
            </div>
          ) : lots.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-300 bg-white py-16 text-center">
              <p className="text-lg font-medium text-neutral-800">Nothing here right now</p>
              <p className="mt-1 text-sm text-neutral-500">New lots are added all the time. Try another category.</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-5">
                {lots.slice(0, shown).map((item, i) => (
                  <ItemCard key={item.id} item={item} index={i % PAGE} />
                ))}
              </div>
              {shown < lots.length && (
                <div className="mt-10 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShown(n => n + PAGE)}
                    className="h-11 rounded-lg border border-neutral-300 bg-white px-6 text-sm font-medium text-neutral-900 hover:border-neutral-900 transition-colors"
                  >
                    Show more lots
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
