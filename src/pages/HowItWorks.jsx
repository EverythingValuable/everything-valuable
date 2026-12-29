import React from "react";
import { Link } from "react-router-dom";
import Walkthrough from "../components/hiw/Walkthrough";
import HowItWorksVideo from "../components/hiw/HowItWorksVideo";

// How buying works, in the order a lot moves: 1stBid$ Preview, Make It Mine, PRI$OMETER.
const STAGES = [
  {
    n: "1",
    name: "1stBid$ Preview",
    body: "The item opens with a starting bid and the seller's PRI$OMETER price on show. Bid any amount. A high bid at or above the PRI$OMETER price when the preview ends wins. If a bid like that comes in during the last 10 minutes, the preview runs 10 minutes longer.",
  },
  {
    n: "2",
    name: "Make It Mine",
    body: "The price lights up. Buy the item outright at that price, first come, first served. You can still bid, up to the price.",
  },
  {
    n: "3",
    name: "PRI$OMETER",
    body: "The price comes down until it meets the high bid, or until someone makes it theirs. No countdown, so waiting is a gamble.",
  },
];

const ENDINGS = [
  ["A preview bid wins", "The high bid is at or above the PRI$OMETER price when the 1stBid$ Preview ends."],
  ["Someone uses Make It Mine", "During Make It Mine or the PRI$OMETER, at the price shown when they confirm."],
  ["The price meets the high bid", "At or above the seller's reserve, the item sells to the high bidder."],
  ["The seller decides", "If the high bid is under the reserve when the PRI$OMETER stops, it goes to the seller as an offer. They have 48 hours to accept. If they decline or don't answer, the item doesn't sell and nobody is charged."],
  ["No sale", "If nobody has bid by the time the PRI$OMETER stops, the item doesn't sell."],
];

const BEFORE = [
  ["Add a card", "You need a card on file to bid. It's only charged the service fee when you win."],
  ["Agree to the terms", "Before your first bid on an item, and each time you use Make It Mine, you agree to the seller's terms of sale and our buying rules."],
  ["Bids are binding", "A bid is a promise to buy at that price if you win. Bids go up in the seller's steps, shown under the bid button."],
  ["Check pickup and shipping", "Every item shows where it is and how it gets to you. Some sellers ship; others offer pickup or a list of shippers."],
];

const FAQ = [
  ["Is there a buyer's premium?", "No. There's one service fee, 10% of the price plus $30, and half of it is credited on the seller's invoice. On a $1,000 item you pay a $130 fee and then $935 to the seller."],
  ["Why doesn't the PRI$OMETER show when it ends?", "So nobody can work out the seller's reserve from how fast the price falls. You decide when the price is right for you."],
  ["Can I bid more than the price?", "Only during the 1stBid$ Preview. Once Make It Mine opens, bids can go up to the price but not past it; to pay the price, use Make It Mine."],
  ["What happens if two people press Make It Mine?", "The first one gets the price held for two minutes to confirm. Others see that someone is checking out and can try again if they don't."],
  ["Who do I pay?", "The seller, directly, using the invoice they send. Everything Valuable only charges the service fee and never takes payment for the item."],
  ["What if my card is declined?", "You have 48 hours to update it. After that the sale is cancelled."],
];

export default function HowItWorks() {
  return (
    <div className="bg-white">
      {/* Intro and the three stages */}
      <section className="border-b border-neutral-200">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-16 md:py-24">
          <h1 className="text-4xl md:text-5xl font-semibold tracking-tight text-neutral-900">How it works</h1>
          <p className="mt-4 max-w-2xl text-lg text-neutral-600 leading-relaxed">
            Every item moves through the same three stages. You can see which stage an item is in, and the price, at any moment.
          </p>
          <ol className="mt-12 grid gap-4 md:grid-cols-3">
            {STAGES.map((s) => (
              <li key={s.n} className="rounded-2xl border border-neutral-200 p-6">
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-neutral-300 text-sm font-semibold text-neutral-900">{s.n}</span>
                <h2 className="mt-5 text-lg font-semibold text-neutral-900">{s.name}</h2>
                <p className="mt-2 text-[15px] leading-relaxed text-neutral-600">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* The one-minute video */}
      <section className="border-b border-neutral-200">
        <div className="max-w-5xl mx-auto px-4 md:px-6 py-16 md:py-20">
          <h2 className="text-3xl font-semibold tracking-tight text-neutral-900">Watch it in a minute</h2>
          <p className="mt-3 max-w-2xl text-neutral-600">One item, from the first bid to the sale.</p>
          <div className="mt-8 shadow-[0_20px_60px_rgba(0,0,0,0.08)] rounded-2xl"><HowItWorksVideo /></div>
        </div>
      </section>

      {/* Walk through one item */}
      <section className="border-b border-neutral-200 bg-[#f7f7f5]">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-16 md:py-24">
          <h2 className="text-3xl font-semibold tracking-tight text-neutral-900">Follow one item</h2>
          <p className="mt-3 max-w-2xl text-neutral-600">A sample lamp from preview to sale. Sample figures.</p>
          <div className="mt-10"><Walkthrough /></div>
        </div>
      </section>

      {/* How an item can end */}
      <section className="border-b border-neutral-200">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-16 md:py-24 grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 className="text-3xl font-semibold tracking-tight text-neutral-900">How an item can end</h2>
            <p className="mt-3 text-neutral-600">Every seller sets a reserve, the least they'll take. It's never shown.</p>
          </div>
          <ul className="lg:col-span-8 divide-y divide-neutral-200 border-y border-neutral-200">
            {ENDINGS.map(([t, d]) => (
              <li key={t} className="grid gap-1 py-4 sm:grid-cols-3 sm:gap-6">
                <p className="font-semibold text-neutral-900">{t}</p>
                <p className="sm:col-span-2 text-[15px] text-neutral-600 leading-relaxed">{d}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Before you bid */}
      <section className="border-b border-neutral-200">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-16 md:py-24">
          <h2 className="text-3xl font-semibold tracking-tight text-neutral-900">Before you bid</h2>
          <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {BEFORE.map(([t, d]) => (
              <div key={t}>
                <h3 className="font-semibold text-neutral-900">{t}</h3>
                <p className="mt-2 text-[15px] text-neutral-600 leading-relaxed">{d}</p>
              </div>
            ))}
          </div>
          <p className="mt-10 text-sm text-neutral-600">
            Read the full <Link to="/terms" className="text-neutral-900 underline underline-offset-2">buying rules</Link>.
          </p>
        </div>
      </section>

      {/* Questions */}
      <section className="border-b border-neutral-200 bg-[#f7f7f5]">
        <div className="max-w-3xl mx-auto px-4 md:px-6 py-16 md:py-24">
          <h2 className="text-3xl font-semibold tracking-tight text-neutral-900">Questions</h2>
          <div className="mt-8 divide-y divide-neutral-200 border-y border-neutral-200">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-neutral-900">
                  {q}
                  <span className="text-neutral-400 transition-transform group-open:rotate-45 text-xl leading-none">+</span>
                </summary>
                <p className="mt-3 text-[15px] text-neutral-600 leading-relaxed">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Next steps */}
      <section>
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-16 md:py-20 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-neutral-900">Ready to look around?</h2>
            <p className="mt-2 text-neutral-600">Selling instead? Galleries, auction houses and dealers can apply to sell.</p>
          </div>
          <div className="flex gap-3">
            <Link to="/browse" className="rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-white hover:bg-primary/90">Browse items</Link>
            <Link to="/sell" className="rounded-lg border border-neutral-300 px-6 py-3 text-sm font-semibold text-neutral-900 hover:bg-neutral-50">Sell with us</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
