import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { motion } from "framer-motion";


export default function HeroSection() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/browse?search=${encodeURIComponent(searchQuery.trim())}`);
      setSearchQuery("");
    }
  };

  return (
    <section>
      <div className="max-w-screen-2xl mx-auto px-4 md:px-6 pt-12 md:pt-16 pb-10 md:pb-14">

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="max-w-4xl mx-auto text-center"
        >
          <h1 className="text-4xl md:text-5xl lg:text-[60px] font-semibold leading-[1.05] tracking-tight text-neutral-900">
            Extraordinary finds.
            <span className="block text-neutral-400">On your terms.</span>
          </h1>
          <p className="mt-4 text-[15px] md:text-base text-neutral-600 leading-relaxed max-w-2xl mx-auto">
            Bid during the preview or make it yours when the price is right.
          </p>

          <form
            onSubmit={handleSearch}
            className="mt-8 flex items-center bg-white border border-neutral-200 rounded-xl overflow-hidden shadow-[0_6px_24px_-12px_rgba(0,0,0,0.2)] focus-within:border-neutral-400 transition-colors max-w-2xl mx-auto"
          >
            <Search className="w-4 h-4 text-neutral-400 flex-shrink-0 ml-4" />
            <input
              type="text"
              placeholder="Search items, artists, makers…"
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

          <p className="mt-5 text-sm text-neutral-500">
            New to Everything Valuable?{" "}
            <Link to="/how-it-works" className="text-neutral-700 underline underline-offset-4 decoration-neutral-300 hover:decoration-neutral-700 transition-colors">
              How it works
            </Link>
          </p>
        </motion.div>

      </div>
    </section>
  );
}
