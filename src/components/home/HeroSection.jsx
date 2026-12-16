import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { MAIN_CATEGORIES } from "@/lib/categoryConfig";
import { liveItemsQuery } from "@/lib/liveItems";

const CATEGORY_LINKS = MAIN_CATEGORIES.filter(c => c.value !== "other");

export default function HeroSection() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const { data: liveItems = [] } = useQuery(liveItemsQuery);

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/browse?search=${encodeURIComponent(searchQuery.trim())}`);
      setSearchQuery("");
    }
  };

  return (
    <section className="bg-[#f6f3ee] border-b border-[#e9e4dc]">
      <div className="max-w-screen-2xl mx-auto px-4 md:px-6 py-14 md:py-20">

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="max-w-4xl mx-auto text-center"
        >
          <h1 className="max-w-3xl mx-auto font-serif text-4xl md:text-5xl lg:text-[56px] font-semibold leading-[1.08] tracking-tight text-neutral-900">
            Art, antiques and jewelry, priced in the open.
          </h1>
          <p className="mt-4 text-[15px] md:text-base text-neutral-600 leading-relaxed max-w-2xl mx-auto">
            Bid during the preview, then watch the price fall. Buy the moment it's right for you.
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

          <nav aria-label="Categories" className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm">
            {CATEGORY_LINKS.map(cat => (
              <Link key={cat.value} to={`/browse?category=${cat.value}`} className="text-neutral-600 hover:text-neutral-900 transition-colors">
                {cat.label}
              </Link>
            ))}
          </nav>

          <p className="mt-6 text-xs text-neutral-500">
            {liveItems.length > 0 && <>{liveItems.length} lots open now<span className="mx-2 text-neutral-300">·</span></>}
            <Link to="/how-it-works" className="text-neutral-700 underline underline-offset-4 decoration-neutral-300 hover:decoration-neutral-700 transition-colors">
              How it works
            </Link>
          </p>
        </motion.div>

      </div>
    </section>
  );
}
