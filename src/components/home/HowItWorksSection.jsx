import React from "react";
import { Link } from "react-router-dom";

// The three phases every item moves through, in plain words. On a wide screen the picture carries the
// words itself, so the list is kept for screen readers only; on a narrow one the phone sits above the list.
const STEPS = [
  {
    n: "01",
    title: "1stBid$ Preview",
    body: "Bid below, at or above the asking price. When Preview ends, the highest bidder wins if their bid meets or exceeds the asking price.",
  },
  {
    n: "02",
    title: "Make It Mine",
    body: "If the top bid is below the asking price, you can buy the item immediately at the asking price, or keep bidding up to that amount.",
  },
  {
    n: "03",
    title: "PRI$OMETER",
    body: "If no one buys the item, the price moves down toward the highest bid. Tap Make It Mine to lock in the current price. If the price reaches the top bid first, that bidder gets the item if the reserve is met. Below it, the seller decides.",
  },
];

export default function HowItWorksSection() {
  return (
    <section className="mt-16 border-t border-neutral-200 py-16 md:mt-24 md:py-24">
      <div className="mx-auto max-w-[1600px] px-4 md:px-10">
        <div className="lg:text-center">
          <h2 className="text-3xl md:text-4xl text-neutral-900">How it works</h2>
          <p className="mt-3 max-w-lg text-neutral-600 lg:mx-auto">
            No auctioneer, no guessing. Every item moves through the same three phases, and you can see where it stands at any moment.
          </p>
        </div>

        {/* Wide screens: the whole picture, phone and phases together */}
        <img src="/media/how-it-works-phases.webp" alt="" width="2100" height="1680" loading="lazy"
          className="mx-auto mt-6 hidden h-auto w-full max-w-[1080px] lg:block" />

        {/* Narrow screens: the phone, then the phases as text you can read at any size */}
        <img src="/media/how-it-works-phone.webp" alt="An item page on a phone, showing the three phases, the opening bid and the asking price" width="730" height="1530" loading="lazy"
          className="mx-auto mt-8 h-auto w-full max-w-[300px] lg:hidden" />
        <ol className="mx-auto mt-8 max-w-xl space-y-8 lg:sr-only">
          {STEPS.map((s) => (
            <li key={s.n}>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">Phase {s.n}</p>
              <h3 className="mt-1 font-serif text-2xl font-medium text-neutral-900">{s.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-neutral-600">{s.body}</p>
            </li>
          ))}
        </ol>

        <div className="mt-10 lg:text-center">
          <Link to="/how-it-works" className="inline-block text-sm font-medium text-neutral-900 underline underline-offset-4 decoration-neutral-300 hover:decoration-neutral-900">
            The full guide to buying
          </Link>
        </div>
      </div>
    </section>
  );
}
