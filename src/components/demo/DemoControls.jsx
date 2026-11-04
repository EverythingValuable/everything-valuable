import React, { useState } from "react";
import { ChevronDown, Gavel, ArrowDown, RotateCcw, X } from "lucide-react";
import { DEMO_PHASES } from "@/components/demo/useDemoListing";
import { setDemoMode, useDemoControlsVisible } from "@/hooks/useDemoMode";

function SliderRow({ label, value, display, min, max, step, onChange }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] uppercase tracking-widest text-neutral-500">{label}</span>
        <span className="font-price text-sm font-semibold text-neutral-100 tabular-nums">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1 accent-[#d43d2a] cursor-pointer"
      />
    </div>
  );
}

export default function DemoControls({ listing, demo }) {
  const [open, setOpen] = useState(true);
  const [visible, setControlsVisible] = useDemoControlsVisible();
  const { state, actions, declineStep, startPrice } = demo;

  const priceMin = Math.round((listing.reserve_price || startPrice * 0.85) * 0.75);
  const fmt = (n) => `$${Math.round(n).toLocaleString("en-US")}`;

  if (!visible) return null;

  return (
    <div className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[340px] z-[60] font-body">
      <div className="bg-neutral-950 border border-neutral-700 shadow-2xl text-neutral-100">
        <div className="w-full flex items-center gap-2 px-4 py-3 border-b border-neutral-800">
          <button onClick={() => setOpen((o) => !o)} className="flex-1 flex items-center justify-between gap-2 min-w-0">
            <span className="flex items-center gap-2 min-w-0">
              <span className="bg-[#d43d2a] text-white text-[10px] font-bold px-1.5 py-0.5 tracking-widest shrink-0">
                DEMO
              </span>
              <span className="text-[10px] uppercase tracking-widest text-neutral-400 truncate">
                Controls — not visible to buyers
              </span>
            </span>
            <ChevronDown className={`w-4 h-4 text-neutral-500 shrink-0 transition-transform ${open ? "" : "rotate-180"}`} />
          </button>
          <button
            onClick={() => setControlsVisible(false)}
            title="Hide demo controls"
            className="p-1 text-neutral-500 hover:text-neutral-100 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {open && (
          <div className="px-4 py-4 space-y-4 max-h-[70vh] overflow-y-auto">
            <div>
              <p className="text-[10px] uppercase tracking-widest text-neutral-500 mb-1.5">Phase</p>
              <div className="grid grid-cols-2 gap-1.5">
                {DEMO_PHASES.map((p) => (
                  <button
                    key={p.key}
                    onClick={() => actions.setPhase(p.key)}
                    className={`h-8 text-xs font-semibold transition-colors ${
                      state.phase === p.key && !state.outcome
                        ? "bg-[#d43d2a] text-white"
                        : "bg-neutral-900 text-neutral-300 border border-neutral-700 hover:border-neutral-500"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
                <button
                  onClick={actions.converge}
                  className={`h-8 text-xs font-semibold transition-colors ${
                    state.outcome
                      ? "bg-[#d43d2a] text-white"
                      : "bg-neutral-900 text-neutral-300 border border-neutral-700 hover:border-neutral-500"
                  }`}
                >
                  Converged / Ended
                </button>
              </div>
            </div>

            <SliderRow
              label="Pri$ometer price"
              value={state.price}
              display={fmt(state.price)}
              min={priceMin}
              max={startPrice}
              step={5000}
              onChange={actions.setPrice}
            />

            <SliderRow
              label="Highest offer"
              value={state.highest}
              display={fmt(state.highest)}
              min={0}
              max={startPrice}
              step={5000}
              onChange={actions.setHighest}
            />

            <SliderRow
              label="Countdown"
              value={state.minutes}
              display={`${state.minutes} min left`}
              min={0}
              max={240}
              step={5}
              onChange={actions.setMinutes}
            />

            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={actions.simulateBid}
                className="h-9 flex items-center justify-center gap-1.5 bg-neutral-800 border border-neutral-700 text-xs font-semibold text-neutral-100 hover:bg-neutral-700 transition-colors"
              >
                <Gavel className="w-3.5 h-3.5" /> Simulate bid
              </button>
              <button
                onClick={actions.tickDown}
                disabled={state.phase !== "phase3" || !!state.outcome}
                className="h-9 flex items-center justify-center gap-1.5 bg-neutral-800 border border-neutral-700 text-xs font-semibold text-neutral-100 hover:bg-neutral-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ArrowDown className="w-3.5 h-3.5" /> Tick {fmt(declineStep)}
              </button>
            </div>

            <div>
              <label className="block">
                <span className="text-[10px] uppercase tracking-widest text-neutral-500">Confidential reserve</span>
                <input
                  type="number"
                  value={state.reserve}
                  onChange={(e) => actions.setReserve(e.target.value)}
                  className="mt-1 w-full h-9 bg-neutral-900 border border-neutral-700 px-2 text-sm text-neutral-100 outline-none focus:border-neutral-500"
                />
              </label>
              <p className="text-[10px] text-neutral-600 mt-1">Demo only — never displayed on the listing.</p>
            </div>

            <div className="flex items-center justify-between border-t border-neutral-800 pt-3">
              <span className="text-[10px] uppercase tracking-widest text-neutral-600">
                {state.bidCount} bid{state.bidCount === 1 ? "" : "s"}
              </span>
              <div className="flex items-center gap-3">
                <button
                  onClick={actions.reset}
                  className="flex items-center gap-1.5 text-[11px] font-semibold text-neutral-400 hover:text-neutral-100 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" /> Reset demo
                </button>
                <button
                  onClick={() => setDemoMode(false)}
                  className="text-[11px] font-semibold text-neutral-500 hover:text-[#d43d2a] transition-colors"
                >
                  Exit demo
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}