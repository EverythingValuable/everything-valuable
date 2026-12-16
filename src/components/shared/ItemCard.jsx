import { thumb } from "@/lib/utils";
import React, { useEffect, useState, useRef } from "react";
import { Heart, MapPin, Clock } from "lucide-react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";

// ── live price (PRI$OMETER phase) ───────────────────────────────────
function useLivePrice(item) {
  const [livePrice, setLivePrice] = useState(item.current_price || item.prisometer_start_price);
  const intervalRef = useRef(null);

  useEffect(() => {
    const isActive = item.status === "prisometer" && !item.make_it_mine_active && item.prisometer_activated_at && item.prisometer_duration_hours;
    if (!isActive) {
      setLivePrice(item.current_price || item.prisometer_start_price);
      return;
    }
    const startTime = new Date(item.prisometer_activated_at).getTime();
    const startPrice = item.prisometer_start_price;
    const reservePrice = item.reserve_price || startPrice * 0.5;
    const belowPercent = item.below_reserve_percent || 10;
    const floorPrice = item.prisometer_floor_price ?? reservePrice * (1 - belowPercent / 100); // the server sends the floor; the reserve stays private
    const durationMs = item.prisometer_duration_hours * 3600000;

    const update = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      setLivePrice(Math.max(startPrice - (startPrice - floorPrice) * progress, floorPrice));
    };
    update();
    intervalRef.current = setInterval(update, 800);
    return () => clearInterval(intervalRef.current);
  }, [item]);

  return livePrice;
}

// When the current phase ends
export function phaseEndsAt(item) {
  if (item.status === "first_bids") return item.first_bids_end || null;
  if (item.status === "buy_now") return item.phase_2_end || null;
  if (item.status === "prisometer" && item.prisometer_activated_at && item.prisometer_duration_hours) {
    return new Date(new Date(item.prisometer_activated_at).getTime() + item.prisometer_duration_hours * 3600000).toISOString();
  }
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

function StatusChip({ status }) {
  if (status === "prisometer" || status === "buy_now") {
    return (
      <span className="inline-flex items-center gap-1.5 shrink-0 rounded-md bg-neutral-100 px-2 py-1 text-[11px] font-medium text-neutral-800">
        <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
        {status === "prisometer" ? "PRI$OMETER Live" : "Buy Now"}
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
    label = "Buy now"; amount = item.prisometer_start_price;
  } else if (hasBid) {
    label = "High bid"; amount = item.highest_bid;
  } else {
    // Same number the lot page shows before any bids: the lower of the low estimate and the start price
    const opening = [item.estimated_low, item.prisometer_start_price].filter(v => v > 0);
    if (opening.length) { label = "Opening bid"; amount = Math.min(...opening); }
  }

  const photo = item.images?.[0];
  const photo2 = item.images?.[1];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(index, 12) * 0.03 }}
      className="group h-full cursor-pointer rounded-xl border border-neutral-200/80 bg-white p-2.5 sm:p-3 transition-all duration-300 hover:border-neutral-300 hover:shadow-[0_10px_30px_-14px_rgba(0,0,0,0.25)]"
      onClick={() => navigate(`/item/${item.id}`)}
    >
      {/* Photo, shown whole on a soft gray square; white photo backgrounds blend into it */}
      <div className="relative aspect-square overflow-hidden rounded-lg bg-[#f3f3f1]" onContextMenu={e => e.preventDefault()}>
        {photo ? (
          <>
            <img
              src={thumb(photo)}
              alt={item.title}
              loading="lazy"
              draggable="false"
              className={`absolute inset-0 h-full w-full object-contain p-4 mix-blend-multiply transition-opacity duration-500 ${photo2 ? "group-hover:opacity-0" : ""}`}
            />
            {photo2 && (
              <img
                src={thumb(photo2)}
                alt=""
                loading="lazy"
                draggable="false"
                className="absolute inset-0 h-full w-full object-contain p-4 mix-blend-multiply opacity-0 transition-opacity duration-500 group-hover:opacity-100"
              />
            )}
          </>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-neutral-300">
            <span className="font-serif text-4xl">EV</span>
          </div>
        )}

        <button
          type="button"
          onClick={toggleSave}
          aria-label={saved ? "Remove from saves" : "Save"}
          className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 shadow-sm transition-transform hover:scale-105"
        >
          <Heart className={`h-[18px] w-[18px] transition-colors ${saved ? "fill-primary text-primary" : "text-neutral-700"}`} />
        </button>
      </div>

      <div className="px-1 pt-3">
        <h3 title={item.title} className="truncate text-sm sm:text-[15px] font-semibold leading-snug text-neutral-900">
          {item.title}
        </h3>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
          <span className="flex min-w-0 items-center gap-1 text-xs text-neutral-500">
            {item.display_location && (
              <>
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{item.display_location}</span>
              </>
            )}
          </span>
          <StatusChip status={item.status} />
        </div>

        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-2 gap-y-1 border-t border-neutral-100 pt-3">
          <div className="min-w-0">
            {label && <p className="text-[11px] text-neutral-500">{label}</p>}
            {amount ? (
              <p className="text-lg sm:text-xl font-semibold leading-tight tabular-nums text-neutral-900">
                {money(amount)}
                {ticking && (
                  <span className="text-sm text-primary animate-price-tick">
                    .{Math.floor((amount % 1) * 100).toString().padStart(2, "0")}
                  </span>
                )}
              </p>
            ) : null}
          </div>
          {countdown && (
            <span className="flex shrink-0 items-center gap-1 pb-0.5 text-xs tabular-nums text-neutral-600">
              <Clock className="h-3.5 w-3.5" />
              {countdown}
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
}
