import React from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";

// The three phases every lot moves through, in plain words
const STEPS = [
  {
    n: "1",
    title: "1stBid$ Preview",
    body: "Bidding opens with the seller's asking price showing. Bid any amount from the opening bid up.",
  },
  {
    n: "2",
    title: "Make It Mine",
    body: "When the preview ends, buy the item outright at the asking price, first come, first served. Or keep bidding.",
  },
  {
    n: "3",
    title: "PRI$OMETER",
    body: "The price comes down toward the highest bid. When the two meet, the item sells. It never shows when it will stop.",
  },
];

export default function HowItWorksSection() {
  return (
    <section className="mt-16 border-t border-neutral-200 py-16 md:mt-24 md:py-24">
      <div className="mx-auto max-w-[1600px] px-4 md:px-10 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
        <div className="lg:col-span-7">
          <h2 className="text-3xl md:text-4xl text-neutral-900">How it works</h2>
          <p className="mt-3 text-neutral-600 max-w-lg">
            No auctioneer, no guessing. Every item moves through the same three steps, and you can see where it stands at any moment.
          </p>

          <ol className="mt-10 space-y-8">
            {STEPS.map((s, i) => (
              <motion.li
                key={s.n}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                className="flex gap-5"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-neutral-300 text-sm font-semibold text-neutral-900">
                  {s.n}
                </span>
                <div>
                  <h3 className="text-lg font-semibold text-neutral-900">{s.title}</h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-neutral-600 max-w-md">{s.body}</p>
                </div>
              </motion.li>
            ))}
          </ol>

          <Link to="/how-it-works" className="mt-10 inline-block text-sm font-medium text-neutral-900 underline underline-offset-4 decoration-neutral-300 hover:decoration-neutral-900">
            The full guide to buying
          </Link>
        </div>

        <div className="lg:col-span-5 flex justify-center">
          <div className="w-full max-w-sm rounded-3xl bg-[#f5f5f4] p-6 md:p-8">
            <img
              src="/media/site/485f64f2c_680F99DC-F429-4F97-91AE-A2AB2C37AF08.png"
              alt="An item on Everything Valuable shown on a phone, with the price and the high bid"
              loading="lazy"
              className="w-full h-auto mix-blend-multiply"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
