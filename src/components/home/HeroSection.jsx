import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { thumb } from "@/lib/utils";
import { MAIN_CATEGORIES } from "@/lib/categoryConfig";
import { liveItemsQuery } from "@/lib/liveItems";

const QUICK_LINKS = ["fine_art", "decorative_art", "jewelry", "watches_clocks", "furniture"];

// One lot per category, in category order, so the strip shows the range of what's for sale
function pickShowcase(items, count) {
  const withPhotos = items.filter(i => i.images?.[0]);
  const picks = [];
  for (const cat of MAIN_CATEGORIES) {
    const lot = withPhotos.find(i => i.category === cat.value && !picks.includes(i));
    if (lot) picks.push(lot);
    if (picks.length === count) return picks;
  }
  for (const lot of withPhotos) {
    if (picks.length === count) break;
    if (!picks.includes(lot)) picks.push(lot);
  }
  return picks;
}

export default function HeroSection() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const { data: liveItems = [] } = useQuery(liveItemsQuery);
  const showcase = useMemo(() => pickShowcase(liveItems, 6), [liveItems]);

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/browse?search=${encodeURIComponent(searchQuery.trim())}`);
      setSearchQuery("");
    }
  };

  return (
    <section className="bg-[#f6f3ee] border-b border-[#e9e4dc]">
      <div className="max-w-screen-2xl mx-auto px-4 md:px-6 pt-12 md:pt-16 pb-10 md:pb-12">

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="max-w-3xl mx-auto text-center"
        >
          <h1 className="font-serif text-4xl md:text-5xl lg:text-[56px] font-semibold leading-[1.08] tracking-tight text-neutral-900">
            Art, antiques and jewelry, priced in the open.
          </h1>
          <p className="mt-4 text-[15px] md:text-base text-neutral-600 leading-relaxed max-w-xl mx-auto">
            Bid early during the preview. Then the price comes down in public until it meets the best offer.
          </p>

          <form
            onSubmit={handleSearch}
            className="mt-8 flex items-center bg-white border border-neutral-300 shadow-sm focus-within:border-neutral-900 transition-colors max-w-2xl mx-auto"
          >
            <Search className="w-4 h-4 text-neutral-400 flex-shrink-0 ml-4" />
            <input
              type="text"
              placeholder="Search paintings, silver, clocks, makers…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search the marketplace"
              className="flex-1 min-w-0 bg-transparent text-[15px] text-neutral-900 placeholder:text-neutral-400 outline-none px-3 py-4"
            />
            <button
              type="submit"
              className="self-stretch px-6 bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors shrink-0"
            >
              Search
            </button>
          </form>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm">
            {QUICK_LINKS.map(key => {
              const cat = MAIN_CATEGORIES.find(c => c.value === key);
              return (
                <Link key={key} to={`/browse?category=${key}`} className="text-neutral-600 hover:text-neutral-900 transition-colors">
                  {cat.label}
                </Link>
              );
            })}
            <span className="text-neutral-300" aria-hidden>|</span>
            <Link to="/how-it-works" className="text-neutral-900 font-medium underline underline-offset-4 decoration-neutral-300 hover:decoration-neutral-900 transition-colors">
              How it works
            </Link>
          </div>
        </motion.div>

        {/* Real lots on the site right now */}
        {showcase.length > 0 && (
          <div className="mt-10 md:mt-12 grid grid-cols-3 md:grid-cols-6 gap-3 md:gap-4">
            {showcase.map((lot, i) => (
              <motion.div
                key={lot.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.1 + i * 0.05 }}
                className={i >= 3 ? "hidden md:block" : ""}
              >
                <Link to={`/item/${lot.id}`} className="group block">
                  <div className="aspect-square bg-white border border-[#e9e4dc] flex items-center justify-center p-3 overflow-hidden">
                    <img
                      src={thumb(lot.images[0], 400)}
                      alt={lot.title}
                      className="max-w-full max-h-full object-contain transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  </div>
                  <p className="mt-2 text-xs text-neutral-600 leading-snug line-clamp-1 group-hover:text-neutral-900">
                    {lot.title}
                  </p>
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
