// The stage names are ours (1stBid$ Preview, Make It Mine, PRI$OMETER). The infocon beside each one says in
// plain words what it means. It opens on a tap or click, so it works on a phone.
import React from "react";
import { Link } from "react-router-dom";
import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export const STAGES = {
  first_bids: {
    name: "1stBid$ Preview",
    short: "Bidding is open",
    body: "Bidding is open. Bid any amount from the opening bid up. If the highest bid reaches the seller's asking price when the preview ends, that bidder wins.",
  },
  buy_now: {
    name: "Make It Mine",
    short: "Buy it now at the asking price",
    body: "You can buy the item outright at the asking price, first come, first served. You can also still bid, up to that price.",
  },
  prisometer: {
    name: "PRI$OMETER",
    short: "The price is dropping",
    body: "The price is coming down toward the highest bid. Buy at the price you see with Make It Mine, or wait and risk someone else taking it. It never shows when it will stop.",
  },
};

export default function StageInfo({ status, className = "", live = false }) {
  const s = STAGES[status];
  if (!s) return null;
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      {live && <span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden="true" />}
      <span>{s.name}</span>
      <Popover>
        <PopoverTrigger asChild>
          <button type="button" aria-label={`What ${s.name} means`} onClick={(e) => e.stopPropagation()}
            className="-m-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-neutral-400 hover:text-neutral-900">
            <Info className="h-3.5 w-3.5" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 rounded-lg border border-neutral-200 bg-white p-4 text-sm font-normal normal-case tracking-normal text-neutral-700 shadow-lg" onClick={(e) => e.stopPropagation()}>
          <p className="font-medium text-neutral-900">{s.name}</p>
          <p className="mt-1 leading-relaxed">{s.body}</p>
          <Link to="/how-it-works" className="mt-2 inline-block underline underline-offset-2">How it works</Link>
        </PopoverContent>
      </Popover>
    </span>
  );
}
