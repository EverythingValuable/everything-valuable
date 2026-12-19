import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Info, Play } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import HowItWorksVideo from "@/components/hiw/HowItWorksVideo";

const STAGES = [
  { key: "first_bids", name: "1stBid$ Preview", body: "Bid any amount. A bid at or above the PRI$OMETER price when the preview ends wins." },
  { key: "buy_now", name: "Make It Mine", body: "The price lights up. Buy it now at that price, or bid up to it." },
  { key: "prisometer", name: "PRI$OMETER", body: "The price comes down until it meets the highest offer. No countdown." },
];

// The (i) on a lot page: what stage this lot is in, how the three stages work, and the video.
export default function HowBuyingWorks({ status, explanation, variant = "icon" }) {
  const [open, setOpen] = useState(false);
  const [watching, setWatching] = useState(false);
  const change = (v) => { setOpen(v); if (!v) setWatching(false); };

  return (
    <>
      {variant === "icon" ? (
        <button type="button" onClick={() => change(true)} aria-label="How buying works"
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900 transition-colors">
          <Info className="h-4 w-4" />
        </button>
      ) : (
        <button type="button" onClick={() => change(true)}
          className="mt-2 flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-900 transition-colors">
          <Info className="h-3 w-3" /> How this works
        </button>
      )}

      <Dialog open={open} onOpenChange={change}>
        <DialogContent className={`${watching ? "w-[94vw] max-w-4xl" : "w-[94vw] max-w-lg"} rounded-2xl p-0 overflow-hidden gap-0`}>
          {watching ? (
            <div className="p-4 sm:p-5">
              <DialogTitle className="text-base font-semibold text-neutral-900 pr-8">How buying works</DialogTitle>
              <DialogDescription className="sr-only">A one-minute video of an item going through all three stages.</DialogDescription>
              <HowItWorksVideo autoPlay className="mt-3" />
              <button type="button" onClick={() => setWatching(false)} className="mt-3 text-sm text-neutral-600 underline underline-offset-2 hover:text-neutral-900">
                Back to the summary
              </button>
            </div>
          ) : (
            <div className="p-6">
              <DialogTitle className="text-lg font-semibold text-neutral-900 pr-8">How buying works</DialogTitle>
              <DialogDescription className="mt-1 text-sm text-neutral-600">Every item goes through the same three stages.</DialogDescription>
              <ol className="mt-5 space-y-3">
                {STAGES.map((s, i) => {
                  const now = s.key === status;
                  return (
                    <li key={s.key} className={`rounded-xl border p-4 ${now ? "border-primary/40 bg-primary/[0.04]" : "border-neutral-200"}`}>
                      <div className="flex items-center gap-2">
                        <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${now ? "bg-primary text-white" : "border border-neutral-300 text-neutral-600"}`}>{i + 1}</span>
                        <span className="font-semibold text-neutral-900">{s.name}</span>
                        {now && <span className="ml-auto text-[11px] font-semibold uppercase tracking-wider text-primary">This item now</span>}
                      </div>
                      <p className="mt-2 text-sm leading-relaxed text-neutral-600">{now && explanation ? explanation : s.body}</p>
                    </li>
                  );
                })}
              </ol>
              <p className="mt-4 text-xs leading-relaxed text-neutral-500">
                When you win, your card pays a service fee of 10% + $30, and half of it comes off the seller's invoice. You pay the seller directly.
              </p>
              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                <button type="button" onClick={() => setWatching(true)}
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-neutral-900 text-sm font-semibold text-white hover:bg-neutral-800">
                  <Play className="h-4 w-4" /> Watch the video (1 min)
                </button>
                <Link to="/how-it-works" onClick={() => change(false)}
                  className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-neutral-200 text-sm font-semibold text-neutral-900 hover:bg-neutral-50">
                  Full guide
                </Link>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
