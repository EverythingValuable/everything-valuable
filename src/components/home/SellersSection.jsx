import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

// A simple seller callout: no photo, so the footer stays the only dark block on the page
export default function SellersSection() {
  return (
    <section className="border-t border-neutral-200 py-14 md:py-20">
      <div className="mx-auto max-w-[1600px] px-4 md:px-10">
        <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl">
            <p className="text-sm font-medium text-neutral-500">For galleries, auction houses, dealers and estates</p>
            <h2 className="mt-2 text-3xl md:text-4xl text-neutral-900">Selling? Bring it here.</h2>
            <p className="mt-3 text-neutral-600 leading-relaxed">
              Set your own opening bid, asking price and reserve, or bring over a whole catalog in a few minutes. Listing is free.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            <Link
              to="/sell"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-neutral-900 px-8 text-sm font-medium text-white hover:bg-black"
            >
              Apply to sell <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/pricing"
              className="inline-flex h-12 items-center justify-center rounded-full border border-neutral-900 px-8 text-sm font-medium text-neutral-900 hover:bg-neutral-900 hover:text-white"
            >
              See seller fees
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
