import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Clock, Info, ChevronDown, Pause, Check } from "lucide-react";

const COLOR_MAP = {
  gray: { text: "text-neutral-500", bg: "bg-neutral-50", border: "border-neutral-200", dot: "bg-neutral-400", price: "text-neutral-500", label: "text-neutral-500" },
  red: { text: "text-[#d43d2a]", bg: "bg-[#fef2f0]", border: "border-[#d43d2a]/30", dot: "bg-[#d43d2a]", price: "text-[#d43d2a]", label: "text-[#d43d2a]" },
  amber: { text: "text-amber-600", bg: "bg-amber-50", border: "border-amber-200", dot: "bg-amber-500", price: "text-amber-600", label: "text-amber-600" },
  green: { text: "text-emerald-600", bg: "bg-emerald-50", border: "border-emerald-200", dot: "bg-emerald-500", price: "text-emerald-600", label: "text-emerald-600" },
};

// CLOSING IN — EV red, used when the gap narrows to within 2%
const CLOSING_COLOR = { text: "text-primary", bg: "bg-[#fef2f0]", border: "border-primary/40", dot: "bg-primary", price: "text-primary", label: "text-primary" };

function phaseColor(item, phaseIndex) {
  const key = phaseIndex === 0 ? item.phase_1_color
    : phaseIndex === 1 ? item.phase_2_color
    : item.phase_3_color;
  return COLOR_MAP[key] || COLOR_MAP[phaseIndex === 0 ? "gray" : phaseIndex === 1 ? "red" : "green"];
}

function useCountdown(targetIso) {
  const [diff, setDiff] = useState(() => targetIso ? new Date(targetIso).getTime() - Date.now() : 0);
  useEffect(() => {
    if (!targetIso) return;
    const tick = () => setDiff(new Date(targetIso).getTime() - Date.now());
    tick();
    const i = setInterval(tick, 1000);
    return () => clearInterval(i);
  }, [targetIso]);
  if (diff <= 0) return null;
  return {
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff % 86400000) / 3600000),
    minutes: Math.floor((diff % 3600000) / 60000),
    seconds: Math.floor((diff % 60000) / 1000),
  };
}

function formatCountdown(cd) {
  if (!cd) return "Ended";
  return `${cd.days > 0 ? `${cd.days}d ` : ""}${cd.hours.toString().padStart(2, "0")}h ${cd.minutes.toString().padStart(2, "0")}m ${cd.seconds.toString().padStart(2, "0")}s`;
}

function ExpandableInfoBox({ explanation }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="w-full overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-900 transition-colors mt-2"
      >
        <Info className="w-3 h-3" />
        <span>{open ? "Hide" : "How this works"}</span>
        <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <p className="mt-2 text-xs text-neutral-700 leading-relaxed bg-neutral-50 rounded-lg px-3 py-2 break-words w-full">
          {explanation}
        </p>
      )}
    </div>
  );
}

function formatShort(cd) {
  if (!cd) return "Ending";
  if (cd.days > 0) return `${cd.days}d ${cd.hours}h ${cd.minutes.toString().padStart(2, "0")}m`;
  return `${cd.hours}h ${cd.minutes.toString().padStart(2, "0")}m ${cd.seconds.toString().padStart(2, "0")}s`;
}

// "Fri 2:09 PM", or "Dec 22, 2:09 PM" when it's more than six days out
function whenLabel(ms) {
  const d = new Date(ms);
  const far = ms - Date.now() > 6 * 86400000;
  const day = far
    ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) + ","
    : d.toLocaleDateString("en-US", { weekday: "short" });
  return `${day} ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
}

// The three phases every lot moves through, so buyers can see what's next.
// The PRI$OMETER step never shows an end time or a length: buyers must never know when it stops.
function PhaseTracker({ item }) {
  const current = item.status === "first_bids" ? 0 : item.status === "buy_now" ? 1 : item.status === "prisometer" ? 2 : -1;
  if (current < 0) return null;

  const previewEnd = item.first_bids_end ? new Date(item.first_bids_end).getTime() : null;
  const mimHours = item.phase_2_duration_hours || 0;
  const mimEnd = item.phase_2_end
    ? new Date(item.phase_2_end).getTime()
    : previewEnd && mimHours ? previewEnd + mimHours * 3600000 : null;
  const mimPrice = item.prisometer_start_price ? `$${Math.floor(item.prisometer_start_price).toLocaleString("en-US")}` : null;

  const steps = [
    {
      name: "1stBid$ Preview",
      now: previewEnd ? `Bid now · ends ${whenLabel(previewEnd)}` : "Bid now",
      next: null,
    },
    {
      name: "Make It Mine",
      now: `Buy now${mimPrice ? ` at ${mimPrice}` : ""}${mimEnd ? ` · ends ${whenLabel(mimEnd)}` : ""}`,
      next: `Buy${mimPrice ? ` at ${mimPrice}` : " at the set price"}${previewEnd ? ` · opens ${whenLabel(previewEnd)}` : ""}`,
    },
    {
      name: "PRI$OMETER",
      now: "The price is moving toward the high bid",
      next: "The price moves toward the high bid",
    },
  ];

  return (
    <ol className="mt-5 border-t border-neutral-100 pt-4" aria-label="Sale phases">
      {steps.map((s, i) => {
        const done = i < current;
        const isNow = i === current;
        const last = i === steps.length - 1;
        return (
          <li key={s.name} className="relative flex gap-3 pb-3 last:pb-0" aria-current={isNow ? "step" : undefined}>
            {!last && (
              <span className={`absolute left-[7px] top-4 bottom-0 w-px ${done ? "bg-neutral-900" : "bg-neutral-300"}`} aria-hidden />
            )}
            <span className="relative mt-0.5 flex h-[15px] w-[15px] shrink-0 items-center justify-center" aria-hidden>
              {done ? (
                <span className="flex h-[15px] w-[15px] items-center justify-center rounded-full bg-neutral-900">
                  <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />
                </span>
              ) : isNow ? (
                <span className="flex h-[15px] w-[15px] items-center justify-center rounded-full border-2 border-neutral-900 bg-white">
                  <span className={`h-[5px] w-[5px] rounded-full ${i === 0 ? "bg-neutral-900" : "bg-primary"}`} />
                </span>
              ) : (
                <span className="h-[15px] w-[15px] rounded-full border-2 border-neutral-300 bg-white" />
              )}
            </span>
            <div className="min-w-0 flex-1 flex flex-wrap items-baseline justify-between gap-x-3">
              <span className={`text-sm ${isNow ? "font-semibold text-neutral-900" : done ? "text-neutral-500" : "text-neutral-700"}`}>
                {s.name}
                {isNow && <span className="ml-2 text-[11px] font-medium text-neutral-500">Now</span>}
              </span>
              <span className={`text-xs ${isNow ? "text-neutral-700" : "text-neutral-400"} tabular-nums`}>
                {done ? "Done" : isNow ? s.now : s.next}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// One block: phase and time left, the price, the high bid, a line on how it works.
// No boxes inside boxes; the lot card around it is the container.
function PriceBlock({ item, dotClass, phaseLabel, live = false, cd = null, priceState = "active", priceHint = null, displayPrice, cents, formatPrice, ticking,
  isPaused, pauseTimeLeft, explanation, note = null, closingIn = false, gap = 0, showGap = false }) {
  const nowMs = Date.now();
  const expiresMs = item.make_it_mine_expires ? new Date(item.make_it_mine_expires).getTime() : 0;
  const hasLock = item.make_it_mine_active === true && expiresMs > nowMs;
  const proximity = closingIn && displayPrice > 0 ? Math.min(1, Math.max(0, 1 - gap / (displayPrice * 0.02))) : 0;
  const offerGap = Math.max(0, displayPrice - (item.highest_bid || 0));

  return (
    <div className="w-full">
      {/* Phase + time left */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {live ? (
            <motion.span animate={{ opacity: [0.35, 1, 0.35] }} transition={{ duration: 1.5, repeat: Infinity }} className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
          ) : (
            <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
          )}
          <span className="text-sm font-semibold text-neutral-900 truncate">{closingIn ? "Closing in on the high bid" : phaseLabel}</span>
        </div>
        {cd !== null && (
          <span className="flex items-center gap-1.5 text-sm tabular-nums text-neutral-600 shrink-0">
            <Clock className="w-4 h-4" /> {formatShort(cd)}
          </span>
        )}
        {hasLock && (
          <span className="flex items-center gap-1 text-xs font-semibold text-amber-700 shrink-0">
            <Pause className="w-3.5 h-3.5" /> Reserved
          </span>
        )}
      </div>

      {hasLock && (
        <div className="mt-3 rounded-lg bg-amber-50 border border-amber-200 px-4 py-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-800">Purchase in progress</span>
            <span className="font-mono text-sm font-bold text-amber-800">
              {Math.floor(pauseTimeLeft / 60)}:{(pauseTimeLeft % 60).toString().padStart(2, "0")}
            </span>
          </div>
          <p className="mt-1 text-xs text-amber-700 leading-relaxed">
            Another buyer started Make It Mine. If they don't finish before the timer runs out, the sale picks up again.
          </p>
        </div>
      )}

      {/* The PRI$OMETER price: shown from the start as the asking price, dim until Make It Mine opens */}
      <div className="mt-4 flex items-center gap-2">
        <span className="text-xs text-neutral-500">PRI$OMETER price</span>
        {priceState === "inactive" && (
          <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium text-neutral-500">Not active yet</span>
        )}
        {priceState === "active" && (
          <span className="inline-flex items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
            <span className="w-1.5 h-1.5 rounded-full bg-primary" /> Active
          </span>
        )}
        {priceState === "moving" && (
          <span className="inline-flex items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" /> Moving
          </span>
        )}
      </div>
      <motion.p
        key={Math.floor(displayPrice)}
        initial={{ opacity: 0.75 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3 }}
        className={`mt-1 text-4xl md:text-5xl font-semibold tracking-tight tabular-nums transition-colors duration-500 ${
          priceState === "inactive" ? "text-neutral-300" : "text-neutral-900"
        }`}
      >
        ${formatPrice(displayPrice)}
        {ticking && (
          <span className="text-xl md:text-2xl text-neutral-900">
            .{cents.toString().padStart(4, "0").slice(0, 2)}
            <span className="text-primary">{cents.toString().padStart(4, "0").slice(2)}</span>
          </span>
        )}
      </motion.p>
      {priceHint && <p className="mt-1.5 text-xs text-neutral-500 leading-relaxed">{priceHint}</p>}

      {closingIn && (
        <div className="mt-3 h-[3px] w-full bg-primary/15 overflow-hidden rounded-full">
          <motion.div animate={{ width: `${Math.round(proximity * 100)}%` }} transition={{ duration: 0.6, ease: "easeOut" }} className="h-full bg-primary" />
        </div>
      )}

      {/* Highest offer */}
      <div className="mt-4 flex items-end justify-between gap-3 rounded-xl bg-neutral-50 px-4 py-3">
        <div>
          <p className="text-xs text-neutral-500">{item.highest_bid > 0 ? "Highest offer" : "Opening bid"}</p>
          <p className="text-2xl font-semibold tabular-nums text-neutral-900">
            ${(item.highest_bid > 0 ? item.highest_bid : (item.opening_bid || 0)).toLocaleString("en-US")}
          </p>
        </div>
        <p className="pb-1 text-xs text-neutral-500 text-right">
          {item.highest_bid > 0
            ? `${item.bid_count || 1} ${(item.bid_count || 1) === 1 ? "bid" : "bids"}`
            : "No bids yet"}
          {showGap && offerGap > 0 && <><br />${offerGap.toLocaleString("en-US", { maximumFractionDigits: 0 })} apart</>}
        </p>
      </div>

      {note && <p className="mt-1 text-xs text-neutral-500">{note}</p>}
      <PhaseTracker item={item} />
      <ExpandableInfoBox explanation={explanation} />
    </div>
  );
}

export default function PriceConvergenceModule({ item, isActive, isPaused, pauseTimeLeft, displayPrice, cents, formatPrice, demoMode = false }) {
  const offerGap = Math.max(0, displayPrice - (item.highest_bid || 0));
  let countdownTarget = null;
  if (item.status === "first_bids") countdownTarget = item.first_bids_end;
  else if (item.status === "buy_now") countdownTarget = item.phase_2_end;
  // Phase 3 (PRI$OMETER) intentionally has no countdown: buyers must never know when it ends.
  const cd = useCountdown(countdownTarget);
  const common = { item, displayPrice, cents, formatPrice, isPaused, pauseTimeLeft };

  if (item.status === "first_bids") {
    return (
      <PriceBlock {...common} dotClass="bg-neutral-400" phaseLabel="1stBid$ Preview" cd={cd}
        priceState="inactive" ticking={false}
        priceHint="The asking price. Bid up to it or above it: if the highest offer reaches it when the preview ends, that bidder wins."
        explanation="Bid any amount from the opening bid up, including at or above the PRI$OMETER price. If the highest offer reaches the PRI$OMETER price when the preview ends, that bidder wins (a late qualifying bid adds a few minutes so others can answer). If no offer reaches it, Make It Mine opens at that price." />
    );
  }

  if (item.status === "buy_now") {
    return (
      <PriceBlock {...common} dotClass="bg-primary" phaseLabel="Make It Mine" live cd={cd}
        priceState="active" ticking={false}
        priceHint="Buy it now at this price with Make It Mine, or bid up to it."
        explanation="The PRI$OMETER price is now active: Make It Mine buys the lot at this price straight away. You can also bid up to this price. If nobody makes it theirs before this phase ends, the PRI$OMETER starts moving the price toward the highest offer." />
    );
  }

  if (item.status === "prisometer") {
    const closingIn = (item.highest_bid || 0) > 0 && displayPrice > 0 && offerGap <= displayPrice * 0.02;
    const gapStep = Math.max(0, Math.round(offerGap / 1000) * 1000);
    return (
      <PriceBlock {...common} dotClass="bg-primary" phaseLabel="PRI$OMETER Live" live
        priceState="moving" ticking={isActive}
        priceHint="The price is moving toward the highest offer. Bid up to the current price."
        closingIn={closingIn} gap={gapStep} showGap={demoMode}
        explanation="The price moves until it meets the highest bid. If that bid is at or above the seller's reserve, the sale completes automatically; if it's below, the seller decides." />
    );
  }

  return null;
}
