import { thumb } from "@/lib/utils";
import React, { useEffect, useState } from "react";
import { isTicking, livePriceAt } from "@/lib/prisometer";
import { Heart } from "lucide-react";
import StageInfo from "@/components/shared/StageInfo";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";

// ── live price (PRI$OMETER phase) ───────────────────────────────────
function useLivePrice(item) {
  const [livePrice, setLivePrice] = useState(() => livePriceAt(item));
  useEffect(() => {
    setLivePrice(livePriceAt(item));
    if (!isTicking(item)) return;
    const t = setInterval(() => setLivePrice(livePriceAt(item)), 800);
    return () => clearInterval(t);
  }, [item]);
  return livePrice;
}

// When the current phase ends. The PRI$OMETER phase has no public end time on purpose:
// buyers must never know when it stops, so it never gets a countdown.
export function phaseEndsAt(item) {
  if (item.status === "first_bids") return item.first_bids_end || null;
  if (item.status === "buy_now") return item.phase_2_end || null;
  return null;
}

function useCountdown(endDateStr) {
  const [timeLeft, setTimeLeft] = useState("");

  useEffect(() => {
    if (!endDateStr) { setTimeLeft(""); return; }
    const update = () => {
      const diff = new Date(endDateStr) - Date.now();
      if (diff <= 0) { setTimeLeft("Ending"); return; }
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      if (h >= 24) setTimeLeft(`${Math.floor(h / 24)}d ${h % 24}h`);
      else if (h >= 1) setTimeLeft(`${h}h ${m.toString().padStart(2, "0")}m`);
      else setTimeLeft(`${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`);
    };
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [endDateStr]);

  return timeLeft;
}

// ── saves: one request for the signed-in user, shared by every card ──
function useSaves() {
  const { data: user } = useQuery({
    queryKey: ["me"],
    queryFn: () => base44.auth.me(),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  const { data: saves = [] } = useQuery({
    queryKey: ["my-saves", user?.email],
    queryFn: () => base44.entities.WatchlistItem.filter({ user_email: user.email }),
    enabled: !!user?.email,
    staleTime: 60000,
  });
  return { user, saves };
}

const money = (n) => `$${Math.floor(n || 0).toLocaleString("en-US")}`;

export function StatusChip({ status }) {
  if (status === "prisometer" || status === "buy_now") {
    return (
      <span className="inline-flex items-center gap-1.5 shrink-0 rounded-md bg-neutral-100 px-2 py-1 text-[11px] font-medium text-neutral-800">
        <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
        {status === "prisometer" ? "PRI$OMETER Live" : "Make It Mine"}
      </span>
    );
  }
  if (status === "first_bids") {
    return (
      <span className="inline-flex shrink-0 rounded-md bg-neutral-100 px-2 py-1 text-[11px] font-medium text-neutral-700">
        1stBid$ Preview
      </span>
    );
  }
  if (status === "withdrawn") {
    return <span className="inline-flex shrink-0 rounded-md bg-neutral-100 px-2 py-1 text-[11px] font-medium text-neutral-700">Withdrawn</span>;
  }
  return null;
}

export default function ItemCard({ item, index = 0 }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const livePrice = useLivePrice(item);
  const countdown = useCountdown(phaseEndsAt(item));
  const { user, saves } = useSaves();
  const saved = saves.find(w => w.item_id === item.id);
  const [busy, setBusy] = useState(false);

  const toggleSave = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) { base44.auth.redirectToLogin(); return; }
    if (busy) return;
    setBusy(true);
    try {
      if (saved) await base44.entities.WatchlistItem.delete(saved.id);
      else await base44.entities.WatchlistItem.create({ item_id: item.id, user_email: user.email });
      await queryClient.invalidateQueries({ queryKey: ["my-saves"] });
      queryClient.invalidateQueries({ queryKey: ["buyer-watchlist"] });
    } finally {
      setBusy(false);
    }
  };

  // The one number a buyer acts on
  const hasBid = item.highest_bid > 0;
  let label = null, amount = null, ticking = false;
  if (item.status === "prisometer") {
    label = "Current price"; amount = livePrice; ticking = !item.make_it_mine_active;
  } else if (item.status === "buy_now") {
    label = "Asking price"; amount = item.prisometer_start_price;
  } else if (hasBid) {
    label = "High bid"; amount = item.highest_bid;
  } else {
    // Same number the lot page shows before any bids: the lower of the low estimate and the start price
    const opening = item.opening_bid > 0 ? [item.opening_bid] : [item.estimated_low, item.prisometer_start_price].filter(v => v > 0);
    if (opening.length) { label = "Opening bid"; amount = Math.min(...opening); }
  }

  const photo = item.images?.[0];
  const photo2 = item.images?.[1];
  const bids = Number(item.bid_count || 0);
  const live = item.status === "prisometer" || item.status === "buy_now";
  // What the countdown is counting to. The PRI$OMETER never gets one.
  const ends = countdown ? (item.status === "first_bids" ? `Preview ends in ${countdown}` : `Make It Mine for ${countdown}`) : null;

  return (
    <motion.article
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: Math.min(index, 12) * 0.03 }}
      className="group cursor-pointer"
      onClick={() => navigate(`/item/${item.id}`)}
    >
      {/* The photo, whole, on a quiet tile. No frame around the card: the object is the card. */}
      <div className="relative aspect-square overflow-hidden bg-[#f4f3f1]" onContextMenu={e => e.preventDefault()}>
        {photo ? (
          <>
            <img src={thumb(photo)} alt={item.title} loading="lazy" draggable="false"
              className={`absolute inset-0 h-full w-full object-contain p-5 mix-blend-multiply transition-all duration-500 group-hover:scale-[1.03] ${photo2 ? "group-hover:opacity-0" : ""}`} />
            {photo2 && (
              <img src={thumb(photo2)} alt="" loading="lazy" draggable="false"
                className="absolute inset-0 h-full w-full object-contain p-5 mix-blend-multiply opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
            )}
          </>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-neutral-300"><span className="font-serif text-4xl">EV</span></div>
        )}
        <button type="button" onClick={toggleSave} aria-label={saved ? "Remove from saves" : "Save"}
          className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 opacity-100 transition md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 aria-pressed:opacity-100"
          aria-pressed={!!saved}>
          <Heart className={`h-[18px] w-[18px] ${saved ? "fill-neutral-900 text-neutral-900" : "text-neutral-700"}`} />
        </button>
      </div>

      <div className="pt-3">
        <StageInfo status={item.status} live={live} className="text-xs text-neutral-500" />
        <h3 title={item.title} className="mt-1 line-clamp-2 font-serif text-[17px] leading-snug text-neutral-900 group-hover:underline group-hover:underline-offset-2">
          {item.title}
        </h3>
        {amount ? (
          <p className="mt-2 text-sm text-neutral-600">
            {label}{" "}
            <span className="font-semibold tabular-nums text-neutral-900">
              {money(amount)}
              {ticking && <span className="animate-price-tick">.{Math.floor((amount % 1) * 100).toString().padStart(2, "0")}</span>}
            </span>
            {item.status === "first_bids" && bids > 0 && <span> · {bids} {bids === 1 ? "bid" : "bids"}</span>}
          </p>
        ) : null}
        <p className="mt-0.5 text-xs text-neutral-500">
          {[ends, item.display_location].filter(Boolean).join(" · ")}
        </p>
      </div>
    </motion.article>
  );
}
