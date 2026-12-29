import React from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";

const usd = (n, cents = false) =>
  `$${Number(n || 0).toLocaleString("en-US", cents ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 })}`;

// The sale price as number tiles that lock in red one by one, left to right:
// the same matching-digits idea as the PRI$OMETER, at the moment it lands.
function PriceTiles({ amount, locked }) {
  const reduce = useReducedMotion();
  const digits = String(Math.round(amount || 0)).split("");
  const n = digits.length;
  return (
    <div className="flex items-center gap-1.5" aria-hidden="true">
      <span className="mr-0.5 text-2xl font-semibold text-neutral-400">$</span>
      {digits.map((d, i) => (
        <React.Fragment key={i}>
          {i > 0 && (n - i) % 3 === 0 && <span className="-mx-0.5 text-xl font-semibold text-neutral-400">,</span>}
          <motion.span
            initial={reduce || !locked ? false : { backgroundColor: "#171717" }}
            animate={{ backgroundColor: locked ? "#D60A1B" : "#171717" }}
            transition={{ delay: 0.15 + i * 0.09, duration: 0.25 }}
            className="inline-flex h-12 w-9 sm:h-14 sm:w-10 items-center justify-center rounded-lg text-2xl sm:text-[28px] font-semibold tabular-nums text-white"
          >
            {d}
          </motion.span>
        </React.Fragment>
      ))}
    </div>
  );
}

function Step({ done, n, children }) {
  return (
    <li className="flex gap-3">
      <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${done ? "bg-neutral-900 text-white" : "border border-neutral-300 text-neutral-500"}`}>
        {done ? <Check className="h-3 w-3" strokeWidth={3} /> : n}
      </span>
      <span className="text-sm leading-relaxed text-neutral-700">{children}</span>
    </li>
  );
}

// What a lot page shows once bidding is over.
//   kind: "sold" | "offer" (the price met a bid under the reserve; the seller decides)
//   via:  "bid" | "make_it_mine" | "seller_accepted"
//   mine: the person looking is the buyer (or the high bidder, for an offer)
export default function LotOutcome({ kind, price, via, mine, sellerName, dueBy }) {
  const seller = sellerName || "The seller";
  const fee = Math.round((price * 0.1 + 30) * 100) / 100;
  const credit = Math.round(fee * 50) / 100;

  if (kind === "offer") {
    return (
      <div className="rounded-2xl border border-neutral-200 bg-white p-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500">Bidding has ended</p>
        <div className="mt-4"><PriceTiles amount={price} locked={false} /></div>
        <p className="mt-4 text-lg font-semibold text-neutral-900">
          {mine ? "Your offer is with the seller" : "The high offer is with the seller"}
        </p>
        <p className="mt-1 text-sm leading-relaxed text-neutral-600">
          The price met the high bid under the seller's reserve. {seller} decides whether to accept it.
          {mine && " If they do, it's yours at this price and your card is charged the service fee."}
          {mine && dueBy && ` They have until ${new Date(dueBy).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}. If they don't answer by then, the offer ends and you aren't charged.`}
        </p>
      </div>
    );
  }

  const how = via === "make_it_mine" ? "Bought with Make It Mine" : via === "seller_accepted" ? "Offer accepted by the seller" : "Won with the high bid";

  return (
    <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
      <div className="p-6">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-900">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" /> Sold
          </span>
          <span className="text-xs text-neutral-500">{how}</span>
        </div>
        <div className="mt-4"><PriceTiles amount={price} locked /></div>
        <p className="mt-4 text-lg font-semibold text-neutral-900">{mine ? "It's yours." : "This item has sold."}</p>
        {!mine && <p className="mt-1 text-sm text-neutral-600">Sold for {usd(price)}. Save a search or set an alert to hear about similar items.</p>}
      </div>
      {mine && (
        <div className="border-t border-neutral-100 bg-neutral-50/70 px-6 py-5">
          <ol className="space-y-3">
            <Step done>Service fee of {usd(fee, true)} charged to your card. Half of it, {usd(credit, true)}, comes off your invoice.</Step>
            <Step n={2}>{seller} sends your invoice for {usd(price - credit, true)}, plus any tax or shipping they add.</Step>
            <Step n={3}>Pay {seller} directly, then pick it up or have it shipped on their terms.</Step>
          </ol>
          <Link
            to="/buyer?view=won"
            className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-xl bg-neutral-900 text-sm font-semibold text-white hover:bg-neutral-800"
          >
            View my purchases
          </Link>
        </div>
      )}
    </div>
  );
}
