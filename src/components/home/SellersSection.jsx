import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

// A simple seller callout: no photo, so the footer stays the only dark block on the page
export default function SellersSection() {
  return (
    <section className="bg-[#f5f5f4] py-14 md:py-20">
      <div className="max-w-6xl mx-auto px-4 md:px-6">
        <div className="rounded-2xl border border-neutral-200/80 bg-white px-6 py-10 md:px-12 md:py-14 flex flex-col md:flex-row md:items-center md:justify-between gap-8">
          <div className="max-w-xl">
            <p className="text-sm font-medium text-neutral-500">For galleries, dealers, collectors and estates</p>
            <h2 className="mt-2 text-3xl md:text-4xl font-semibold tracking-tight text-neutral-900">Selling? Bring it here.</h2>
            <p className="mt-3 text-neutral-600 leading-relaxed">
              List your pieces with your own start price, reserve and timing, or bring over a whole catalog in a few minutes.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            <Link
              to="/sell"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-white hover:bg-primary/90 transition-colors"
            >
              Apply to sell <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/pricing"
              className="inline-flex h-12 items-center justify-center rounded-xl border border-neutral-300 bg-white px-6 text-sm font-semibold text-neutral-900 hover:border-neutral-900 transition-colors"
            >
              See seller fees
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
