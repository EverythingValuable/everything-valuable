import React, { useEffect, useRef, useState } from "react";
import DigitMeter from "./DigitMeter";

// One sample lot, followed through every stage. Sample figures only.
const LOT = { title: "Gallé Cameo Glass Table Lamp", place: "Kingston, NY 12401", price: 18000, opening: 8000, bid: 12500 };
const usd = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
const FEE = Math.round(LOT.bid * 0.1 + 30);
const CREDIT = FEE / 2;

const STAGES = [
  {
    key: "preview",
    tab: "1stBid$ Preview",
    title: "Bid early while the price is shown",
    body: [
      `The item opens at ${usd(LOT.opening)}. You can see the seller's PRI$OMETER price, ${usd(LOT.price)}, but it isn't active yet.`,
      "Bid any amount from the opening bid up, even past the PRI$OMETER price. If the high bid is at or above that price when the preview ends, that bidder wins.",
    ],
  },
  {
    key: "mim",
    tab: "Make It Mine",
    title: "The price lights up",
    body: [
      `Now anyone can buy the lamp outright at ${usd(LOT.price)} with Make It Mine. The first buyer to confirm gets it.`,
      "When you press Make It Mine, the price is held for you for two minutes while you confirm. You can still bid instead, up to the price but not past it.",
    ],
  },
  {
    key: "prisometer",
    tab: "PRI$OMETER",
    title: "The price comes down to meet the bids",
    body: [
      "The PRI$OMETER lowers the price, little by little. There's no countdown: nobody knows exactly when it stops.",
      "Make It Mine still works at the current price, and you can raise your bid up to it. When the price meets the high bid, the item sells to that bidder, as long as the bid is at or above the seller's hidden reserve.",
    ],
  },
  {
    key: "sold",
    tab: "After the sale",
    title: "You pay a small fee now and the seller later",
    body: [
      `The winner's card is charged the Everything Valuable service fee: 10% plus $30, so ${usd(FEE)} here. Half of it, ${usd(CREDIT)}, comes off the seller's invoice.`,
      "The seller sends the invoice and you pay them directly, by the methods they list. Pickup or shipping follows the seller's terms.",
    ],
  },
];

function LotFrame({ badge, badgeTone = "light", children }) {
  const tone = badgeTone === "red" ? "bg-primary text-white" : badgeTone === "dark" ? "bg-neutral-900 text-white" : "bg-white text-neutral-800 border border-neutral-200";
  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-neutral-900">{LOT.title}</p>
          <p className="text-xs text-neutral-500 mt-0.5">{LOT.place}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${tone}`}>{badge}</span>
      </div>
      <div className="mt-5">{children}</div>
    </div>
  );
}

const Stat = ({ label, value, muted }) => (
  <div>
    <p className="text-[11px] uppercase tracking-wider text-neutral-500">{label}</p>
    <p className={`mt-0.5 text-2xl font-semibold tabular-nums ${muted ? "text-neutral-400" : "text-neutral-900"}`}>{value}</p>
  </div>
);

function PreviewPanel() {
  return (
    <LotFrame badge="1stBid$ Preview">
      <div className="grid grid-cols-2 gap-4">
        <Stat label="High bid" value={usd(LOT.bid)} />
        <Stat label="PRI$OMETER price" value={usd(LOT.price)} muted />
      </div>
      <p className="mt-2 text-xs text-neutral-500">The price is shown but not active yet. Opening bid {usd(LOT.opening)}.</p>
      <div className="mt-5 grid grid-cols-3 gap-2">
        {[12750, 13000, 13250].map((b, i) => (
          <span key={b} className={`rounded-lg py-2.5 text-center text-sm font-semibold ${i === 0 ? "bg-neutral-900 text-white" : "border border-neutral-200 text-neutral-800"}`}>{usd(b)}</span>
        ))}
      </div>
      <span className="mt-3 block rounded-lg bg-primary py-3 text-center text-sm font-semibold text-white">Place bid · {usd(12750)}</span>
    </LotFrame>
  );
}

function MimPanel() {
  return (
    <LotFrame badge="Make It Mine" badgeTone="red">
      <div className="grid grid-cols-2 gap-4">
        <Stat label="Make It Mine price" value={usd(LOT.price)} />
        <Stat label="High bid" value={usd(LOT.bid)} />
      </div>
      <span className="mt-5 block rounded-lg bg-primary py-3 text-center text-sm font-semibold text-white">Make It Mine · {usd(LOT.price)}</span>
      <span className="mt-2 block rounded-lg border border-neutral-200 py-3 text-center text-sm font-semibold text-neutral-800">Or bid up to {usd(LOT.price)}</span>
    </LotFrame>
  );
}

function PrisometerPanel() {
  const [price, setPrice] = useState(LOT.price);
  const [playing, setPlaying] = useState(false);
  const timer = useRef(null);
  const sold = price <= LOT.bid;

  useEffect(() => {
    if (!playing) return undefined;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setPrice(LOT.bid); setPlaying(false); return undefined; }
    timer.current = setInterval(() => {
      setPrice((p) => {
        const next = Math.max(LOT.bid, p - 55);
        if (next <= LOT.bid) setPlaying(false);
        return next;
      });
    }, 40);
    return () => clearInterval(timer.current);
  }, [playing]);

  return (
    <LotFrame badge={sold ? "Sold" : "PRI$OMETER"} badgeTone="dark">
      <div className="py-2 overflow-x-auto">
        <DigitMeter price={price} bid={LOT.bid} />
      </div>
      <p className="mt-4 text-center text-sm font-medium text-neutral-800" aria-live="polite">
        {sold ? `Sold at ${usd(LOT.bid)} to the high bidder` : `${usd(price - LOT.bid)} between the price and the high bid`}
      </p>
      <div className="mt-5 flex items-center gap-3">
        <input
          type="range" min={LOT.bid} max={LOT.price} step={10}
          value={LOT.price + LOT.bid - price}
          onChange={(e) => { setPlaying(false); setPrice(LOT.price + LOT.bid - Number(e.target.value)); }}
          aria-label="Lower the price (demo)"
          className="flex-1 accent-[#D60A1B]"
        />
        <button type="button" onClick={() => { if (sold) setPrice(LOT.price); setPlaying(true); }}
          className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white">
          {sold ? "Replay" : "Play"}
        </button>
      </div>
      <p className="mt-2 text-[11px] text-neutral-400">Demo only. On a real item the price moves on its own.</p>
    </LotFrame>
  );
}

function SoldPanel() {
  const rows = [
    ["Winning bid", usd(LOT.bid)],
    ["Service fee, charged to your card now", usd(FEE)],
    ["Credit on the seller's invoice", `−${usd(CREDIT)}`],
  ];
  return (
    <LotFrame badge="Sold">
      <dl className="divide-y divide-neutral-100 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between py-2.5"><dt className="text-neutral-600">{k}</dt><dd className="font-medium tabular-nums text-neutral-900">{v}</dd></div>
        ))}
        <div className="flex justify-between py-3"><dt className="font-semibold text-neutral-900">You pay the seller</dt><dd className="font-semibold tabular-nums text-neutral-900">{usd(LOT.bid - CREDIT)}</dd></div>
      </dl>
      <p className="text-xs text-neutral-500">Plus any shipping and sales tax the seller adds to the invoice.</p>
    </LotFrame>
  );
}

const PANELS = { preview: PreviewPanel, mim: MimPanel, prisometer: PrisometerPanel, sold: SoldPanel };

export default function Walkthrough() {
  const [i, setI] = useState(0);
  const stage = STAGES[i];
  const Panel = PANELS[stage.key];
  return (
    <div>
      <div role="tablist" aria-label="Stages of a sale" className="flex gap-1 overflow-x-auto rounded-xl bg-neutral-100 p-1">
        {STAGES.map((s, n) => (
          <button key={s.key} role="tab" aria-selected={n === i} onClick={() => setI(n)}
            className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${n === i ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-600 hover:text-neutral-900"}`}>
            <span className="text-neutral-400 mr-1.5">{n + 1}</span>{s.tab}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="mt-8 grid gap-8 lg:grid-cols-2 lg:gap-12 items-start">
        <div>
          <h3 className="text-2xl font-semibold tracking-tight text-neutral-900">{stage.title}</h3>
          {stage.body.map((p) => <p key={p} className="mt-4 text-[15px] leading-relaxed text-neutral-600">{p}</p>)}
          <div className="mt-8 flex gap-3">
            <button type="button" disabled={i === 0} onClick={() => setI(i - 1)}
              className="rounded-lg border border-neutral-200 px-4 py-2 text-sm font-medium text-neutral-800 disabled:opacity-40">Back</button>
            {i < STAGES.length - 1 && (
              <button type="button" onClick={() => setI(i + 1)}
                className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white">Next: {STAGES[i + 1].tab}</button>
            )}
          </div>
        </div>
        <Panel key={stage.key} />
      </div>
    </div>
  );
}
