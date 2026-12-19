import React from "react";
import { Link } from "react-router-dom";

const POINTS = [
  ["The price is on the table", "Every item shows the seller's asking price from the first day. You can bid under it, wait for it to come down, or pay it and be done."],
  ["Sellers are approved", "Galleries, auction houses and dealers apply to sell, and we review each one before their items go up."],
  ["No buyer's premium", "One service fee when you win, with half credited back on the seller's invoice."],
  ["You deal with the seller", "You pay the seller directly and arrange pickup or shipping with them, under their terms of sale. Those terms are on every item."],
];

export default function About() {
  return (
    <div className="bg-white">
      <section className="border-b border-neutral-200">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-16 md:py-24">
          <h1 className="text-4xl md:text-5xl font-semibold tracking-tight text-neutral-900">About Everything Valuable</h1>
          <p className="mt-4 max-w-2xl text-lg text-neutral-600 leading-relaxed">
            Everything Valuable is a marketplace for art, antiques, jewelry, watches and design, sold by galleries, auction houses and dealers.
          </p>
          <p className="mt-4 max-w-2xl text-neutral-600 leading-relaxed">
            Auctions make you guess what a piece will go for and then add a premium on top. Fixed-price listings sit until someone blinks. Here an item opens for bids with its asking price showing, can be bought outright at that price, and then the PRI$OMETER brings the price down until it meets the highest bid.
          </p>
        </div>
      </section>

      <section className="border-b border-neutral-200">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-14">
          <dl className="grid gap-x-12 gap-y-8 md:grid-cols-2">
            {POINTS.map(([t, d]) => (
              <div key={t}>
                <dt className="font-medium text-neutral-900">{t}</dt>
                <dd className="mt-1 text-neutral-600 leading-relaxed">{d}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-10 text-neutral-600">
            <Link to="/how-it-works" className="underline underline-offset-2">How it works</Link>, step by step, with answers to common questions. Fees are on the <Link to="/pricing" className="underline underline-offset-2">pricing page</Link>.
          </p>
        </div>
      </section>

      <section>
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-14">
          <h2 className="text-xl font-semibold text-neutral-900">Get in touch</h2>
          <p className="mt-2 max-w-2xl text-neutral-600 leading-relaxed">
            Questions about an item go to its seller, from the item page. For anything else, write to{" "}
            <a href="mailto:info@everythingvaluable.com" className="underline underline-offset-2">info@everythingvaluable.com</a>.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/browse" className="inline-flex h-11 items-center rounded-lg bg-neutral-900 px-5 text-sm font-medium text-white hover:bg-black">Browse items</Link>
            <Link to="/sell" className="inline-flex h-11 items-center rounded-lg border border-neutral-300 px-5 text-sm font-medium text-neutral-900 hover:bg-neutral-50">Sell with us</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
