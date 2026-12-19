import React from "react";
import { Link } from "react-router-dom";

// Fees, in the same plain voice as How it works. The numbers here match src/lib/terms.js and server/fees.js.
const EXAMPLES = [1000, 5000, 20000].map((price) => {
  const fee = price * 0.1 + 30;
  return { price, fee, credit: fee / 2, toSeller: price - fee / 2, total: price + fee / 2 };
});
const usd = (n) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

const BUYERS = [
  ["One service fee", "10% of the price plus $30, on every item you win, however you win it."],
  ["Half comes back", "Half of the fee is taken off the amount you owe the seller."],
  ["Charged when you win", "The fee goes on your card on file when you win. Nothing is charged for bidding, saving or browsing."],
  ["You pay the seller for the item", "The seller sends an invoice and you pay them directly. Shipping and sales tax, if any, are on that invoice."],
];
const SELLERS = [
  ["Free to list", "No listing fee, no monthly fee, no charge for photos or imports."],
  ["No commission taken from you", "Everything Valuable doesn't take a cut of your sale or hold your money."],
  ["You give the buyer a credit", "Half of the buyer's service fee comes off your invoice. On a $1,000 sale that's $65, so you invoice $935."],
  ["You're paid directly", "The buyer pays you, the way you choose to be paid."],
];

function Column({ title, rows }) {
  return (
    <div>
      <h2 className="text-xl font-semibold text-neutral-900">{title}</h2>
      <dl className="mt-5 space-y-5">
        {rows.map(([t, d]) => (
          <div key={t}>
            <dt className="font-medium text-neutral-900">{t}</dt>
            <dd className="mt-1 text-neutral-600 leading-relaxed">{d}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function Pricing() {
  return (
    <div className="bg-white">
      <section className="border-b border-neutral-200">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-16 md:py-24">
          <h1 className="text-4xl md:text-5xl font-semibold tracking-tight text-neutral-900">Pricing and fees</h1>
          <p className="mt-4 max-w-2xl text-lg text-neutral-600 leading-relaxed">
            No buyer's premium. One service fee of 10% plus $30 when you win, and half of it comes back off the seller's invoice. Listing is free.
          </p>
        </div>
      </section>

      <section className="border-b border-neutral-200">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-14 grid gap-12 md:grid-cols-2">
          <Column title="If you're buying" rows={BUYERS} />
          <Column title="If you're selling" rows={SELLERS} />
        </div>
      </section>

      <section className="border-b border-neutral-200 bg-neutral-50">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-14">
          <h2 className="text-xl font-semibold text-neutral-900">What it comes to</h2>
          <p className="mt-2 text-neutral-600">Before any shipping or sales tax the seller adds.</p>
          <div className="mt-6 overflow-x-auto rounded-xl border border-neutral-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-200 text-neutral-500">
                  <th scope="col" className="px-4 py-3 font-medium">Winning price</th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">Service fee</th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">Credit on the invoice</th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">You pay the seller</th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">Buyer pays in all</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {EXAMPLES.map((e) => (
                  <tr key={e.price} className="border-b border-neutral-100 last:border-0">
                    <td className="px-4 py-3 font-medium text-neutral-900">{usd(e.price)}</td>
                    <td className="px-4 py-3 text-right">{usd(e.fee)}</td>
                    <td className="px-4 py-3 text-right">−{usd(e.credit)}</td>
                    <td className="px-4 py-3 text-right">{usd(e.toSeller)}</td>
                    <td className="px-4 py-3 text-right font-medium text-neutral-900">{usd(e.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 max-w-2xl text-sm text-neutral-600">
            If your card is declined for the fee, you have 48 hours to update it before the sale is cancelled. The full rules are in the <Link to="/terms" className="underline underline-offset-2">buying rules</Link>.
          </p>
        </div>
      </section>

      <section>
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-14 flex flex-wrap items-center gap-3">
          <Link to="/browse" className="inline-flex h-11 items-center rounded-lg bg-neutral-900 px-5 text-sm font-medium text-white hover:bg-black">Browse items</Link>
          <Link to="/sell" className="inline-flex h-11 items-center rounded-lg border border-neutral-300 px-5 text-sm font-medium text-neutral-900 hover:bg-neutral-50">Sell with us</Link>
          <Link to="/how-it-works" className="ml-1 text-sm text-neutral-600 underline underline-offset-2">How buying works</Link>
        </div>
      </section>
    </div>
  );
}
