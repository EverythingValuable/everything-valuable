import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { liveItemsQuery } from "@/lib/liveItems";
import { MAIN_CATEGORIES } from "@/lib/categoryConfig";
import ItemCard from "@/components/shared/ItemCard";
import FeaturedHero from "@/components/home/FeaturedHero";
import HowItWorksSection from "@/components/home/HowItWorksSection";
import SellersSection from "@/components/home/SellersSection";

// Home: one featured lot, then rows of lots by what's happening to them. The full filterable grid is Browse.
const ROW = 4;

function Row({ title, note, to, lots }) {
  if (!lots.length) return null;
  return (
    <section className="mx-auto max-w-[1600px] px-4 pt-14 md:px-10 md:pt-20">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl md:text-3xl">{title}</h2>
          {note && <p className="mt-1 text-sm text-neutral-500">{note}</p>}
        </div>
        {to && <Link to={to} className="shrink-0 text-sm underline underline-offset-4 hover:text-black">View all</Link>}
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4 md:gap-x-6">
        {lots.slice(0, ROW).map((item, i) => <ItemCard key={item.id} item={item} index={i} />)}
      </div>
    </section>
  );
}

export default function Home() {
  const { data: items = [], isLoading } = useQuery(liveItemsQuery);
  const rows = useMemo(() => {
    const t = (iso) => (iso ? new Date(iso).getTime() : Infinity);
    const preview = items.filter((i) => i.status === "first_bids").sort((a, b) => t(a.first_bids_end) - t(b.first_bids_end));
    const ending = preview.slice(0, ROW);
    const shown = new Set(ending.map((i) => i.id));
    // Just added: newest first, leaving out what the first row already shows when there's enough else
    const newest = [...items].sort((a, b) => t(b.created_date) - t(a.created_date));
    const fresh = newest.filter((i) => !shown.has(i.id));
    return {
      ending,
      mim: items.filter((i) => i.status === "buy_now"),
      prisometer: items.filter((i) => i.status === "prisometer"),
      added: fresh.length >= ROW ? fresh : newest,
    };
  }, [items]);
  const categories = MAIN_CATEGORIES.map((c) => ({ ...c, count: items.filter((i) => i.category === c.value).length })).filter((c) => c.count > 0);

  return (
    <div className="bg-white">
      {isLoading ? <div className="min-h-[520px] border-b border-neutral-200 bg-[#f4f3f1]" /> : <FeaturedHero items={items} />}

      <Row title="Ending soon" note="Previews closing first. Bid before they do." to="/browse?status=first_bids" lots={rows.ending} />
      <Row title="Make It Mine now" note="Buy at the asking price, first come, first served." to="/browse?status=buy_now" lots={rows.mim} />
      <Row title="On the PRI$OMETER" note="Prices dropping right now." to="/browse?status=prisometer" lots={rows.prisometer} />
      <Row title="Just added" to="/browse" lots={rows.added} />

      {categories.length > 0 && (
        <section className="mx-auto max-w-[1600px] px-4 pt-14 md:px-10 md:pt-20">
          <h2 className="mb-6 text-2xl md:text-3xl">Browse by category</h2>
          <ul className="grid grid-cols-2 border-t border-neutral-200 md:grid-cols-4">
            {categories.map((c) => (
              <li key={c.value} className="border-b border-neutral-200">
                <Link to={`/browse?category=${c.value}`} className="flex items-baseline justify-between gap-3 py-4 pr-6 hover:underline hover:underline-offset-4">
                  <span className="font-serif text-lg">{c.label}</span>
                  <span className="text-sm tabular-nums text-neutral-500">{c.count}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link to="/browse" className="mt-8 inline-flex h-12 items-center rounded-full border border-neutral-900 px-8 text-sm font-medium hover:bg-neutral-900 hover:text-white">
            See all {items.length} items
          </Link>
        </section>
      )}

      <HowItWorksSection item={items.find((i) => i.images?.[0] && i.category === "fine_art") || items.find((i) => i.images?.[0])} />
      <SellersSection />
    </div>
  );
}
