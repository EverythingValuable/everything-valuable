// Dimensions calculator: type the measurements once, in inches or centimetres, and get the catalog line with both.
// Extra sets cover a frame, a base, a pair, and so on.
import React, { useEffect, useRef, useState } from "react";
import { convert, formatDimensions } from "@/lib/dimensions";
import { INPUT } from "./ui";

const blankSet = (label = "") => ({ label, h: "", w: "", l: "" });
const SUGGEST = ["Frame", "Sight", "Base", "Each", "Overall"];

export default function DimensionsCalculator({ open, onClose, onUse }) {
  const [unit, setUnit] = useState("in");
  const [approx, setApprox] = useState(false);
  const [sets, setSets] = useState([blankSet()]);
  const first = useRef(null);
  useEffect(() => { if (open) { setSets([blankSet()]); setApprox(false); setTimeout(() => first.current?.focus(), 0); } }, [open]);
  useEffect(() => {
    if (!open) return;
    const key = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, onClose]);
  if (!open) return null;

  const change = (i, k, v) => setSets((all) => all.map((s, j) => (j === i ? { ...s, [k]: v } : s)));
  const result = formatDimensions(sets, { unit, approx });
  const other = unit === "in" ? "cm" : "in";
  const box = `${INPUT} h-9 px-2 text-center tabular-nums`;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:items-center" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="dim-title" className="w-full max-w-lg rounded-[14px] bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="dim-title" className="m-0 text-base font-semibold">Dimensions calculator</h2>
            <p className="m-0 mt-1 text-[13px] text-[#6b6b6b]">Type the measurements once. The other unit is worked out for you.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-xl leading-none text-[#6b6b6b] hover:text-black">×</button>
        </div>

        <div className="mt-4 inline-flex rounded-[10px] border border-[#e7e5e4] p-0.5 text-[13px]" role="group" aria-label="I measured in">
          {[["in", "Inches"], ["cm", "Centimetres"]].map(([k, l]) => (
            <button key={k} type="button" aria-pressed={unit === k} onClick={() => setUnit(k)} className={`h-8 rounded-[8px] px-3 font-medium ${unit === k ? "bg-[#171717] text-white" : "text-[#404040]"}`}>{l}</button>
          ))}
        </div>
        <p className="m-0 mt-2 text-xs text-[#6b6b6b]">{unit === "in" ? "Use decimals: 33.75 for 33 3/4." : "Inches are rounded to the nearest eighth."}</p>

        <div className="mt-4 space-y-4">
          {sets.map((s, i) => (
            <fieldset key={i} className="m-0 rounded-[10px] border border-[#e7e5e4] p-3">
              <div className="flex items-center gap-2">
                <label className="text-[13px] font-medium" htmlFor={`dim-label-${i}`}>Label</label>
                <input id={`dim-label-${i}`} list="dim-labels" value={s.label} onChange={(e) => change(i, "label", e.target.value)} placeholder={i === 0 ? "Optional" : "Frame"} className={`${INPUT} h-9 flex-1`} />
                {i > 0 && <button type="button" onClick={() => setSets((all) => all.filter((_, j) => j !== i))} className="text-[13px] text-[#6b6b6b] underline underline-offset-2">Remove</button>}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {[["h", "Height"], ["w", "Width"], ["l", "Depth or length"]].map(([k, l], n) => (
                  <label key={k} className="block text-xs text-[#525252]">
                    {l}
                    <input ref={i === 0 && n === 0 ? first : undefined} inputMode="decimal" value={s[k]} onChange={(e) => change(i, k, e.target.value)} className={`${box} mt-1`} aria-label={`${l} in ${unit === "in" ? "inches" : "centimetres"}`} />
                    <span className="mt-1 block h-4 text-center tabular-nums text-[#6b6b6b]">{convert(s[k], unit) && `${convert(s[k], unit)} ${other}`}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <datalist id="dim-labels">{SUGGEST.map((x) => <option key={x} value={x} />)}</datalist>
          {sets.length < 4 && <button type="button" onClick={() => setSets((all) => [...all, blankSet(all.length === 1 ? "Frame" : "")])} className="text-[13px] font-medium underline underline-offset-2">Add more dimensions (a frame, a base, each of a pair)</button>}
        </div>

        <label className="mt-4 flex items-center gap-2 text-[13px]"><input type="checkbox" checked={approx} onChange={(e) => setApprox(e.target.checked)} /> These are approximate</label>

        <div className="mt-3 min-h-[44px] rounded-[10px] bg-[#fef9c3] px-3 py-2.5 text-sm" aria-live="polite">{result || <span className="text-[#6b6b6b]">The finished line shows here.</span>}</div>

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-10 rounded-[10px] border border-[#d4d4d4] bg-white px-4 text-sm font-medium">Cancel</button>
          <button type="button" disabled={!result} onClick={() => { onUse(result); onClose(); }} className="h-10 rounded-[10px] bg-[#171717] px-4 text-sm font-medium text-white hover:bg-black disabled:opacity-40">Use these dimensions</button>
        </div>
      </div>
    </div>
  );
}
