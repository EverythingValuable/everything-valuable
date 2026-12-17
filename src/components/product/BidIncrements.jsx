import React, { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

const usd = (n) => `$${Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

// The seller's bid steps, under the bid area: how much each next bid goes up from the current bid
export default function BidIncrements({ tiers }) {
  const [open, setOpen] = useState(false);
  const rows = (tiers || []).filter((t) => t && t.increment > 0).sort((a, b) => a.min - b.min);
  if (!rows.length) return null;
  return (
    <div className="rounded-xl border border-neutral-200/80">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-neutral-900">
        Bid increments
        {open ? <ChevronUp className="h-4 w-4 text-neutral-500" /> : <ChevronDown className="h-4 w-4 text-neutral-500" />}
      </button>
      {open && (
        <table className="w-full border-t border-neutral-100 text-[13px]">
          <thead>
            <tr className="text-left text-xs text-neutral-500">
              <th scope="col" className="px-4 py-2 font-medium">Current bid</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Next bid goes up by</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t, i) => {
              const next = rows[i + 1];
              const range = next ? `${usd(t.min)} to ${usd(Math.ceil(next.min) - 1)}` : `${usd(t.min)} and up`;
              return (
                <tr key={i} className="border-t border-neutral-100">
                  <td className="px-4 py-2 tabular-nums text-neutral-700">{range}</td>
                  <td className="px-4 py-2 text-right font-medium tabular-nums text-neutral-900">{usd(t.increment)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
