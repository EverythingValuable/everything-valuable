import { thumb } from "@/lib/utils";
import React, { useEffect, useState, useRef } from "react";
import { Heart } from "lucide-react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useQueryClient } from "@tanstack/react-query";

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

function useCountdown(endDateStr) {
  const [timeLeft, setTimeLeft] = useState("");

  useEffect(() => {
    if (!endDateStr) return;
    const update = () => {
      const diff = new Date(endDateStr) - Date.now();
      if (diff <= 0) { setTimeLeft("Ended"); return; }
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      if (h >= 24) {
        const d = Math.floor(h / 24);
        setTimeLeft(`${d}d ${h % 24}h`);
      } else {
        setTimeLeft(`${h}h ${m.toString().padStart(2, "0")}m ${s.toString().padStart(2, "0")}s`);
      }
    };
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [endDateStr]);

  return timeLeft;
}

export default function ItemCard({ item, index = 0 }) {
  const navigate = useNavigate();
  const livePrice = useLivePrice(item);
  const countdown = useCountdown(item.status === "first_bids" ? item.first_bids_end : item.status === "buy_now" ? item.phase_2_end : null);
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);

  const [watchlistEntry, setWatchlistEntry] = useState(null);

  useEffect(() => {
    base44.auth.me().then(setUser).catch(() => {});
  }, []);

  useEffect(() => {
    if (!user?.email) return;
    const delay = 200 + (index % 10) * 150;
    const timeout = setTimeout(() => {
      base44.entities.WatchlistItem.filter({ item_id: item.id, user_email: user.email })
        .then(r => setWatchlistEntry(r[0] || null))
        .catch(() => {});
    }, delay);
    return () => clearTimeout(timeout);
  }, [user?.email, item.id]);

  const isSaved = !!watchlistEntry;
  const handleWatchlist = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) { base44.auth.redirectToLogin(); return; }
    if (isSaved) {
      await base44.entities.WatchlistItem.delete(watchlistEntry.id);
      setWatchlistEntry(null);
    } else {
      const created = await base44.entities.WatchlistItem.create({ item_id: item.id, user_email: user.email });
      setWatchlistEntry(created);
    }
    queryClient.invalidateQueries({ queryKey: ["buyer-watchlist"] });
  };

  const isPrisometer = item.status === "prisometer";

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: index * 0.05 }}
      className="group cursor-pointer"
      onClick={() => navigate(`/item/${item.id}`)}
    >
        {/* ── IMAGE ─────────────────────────────────── */}
        <div className="relative overflow-hidden bg-white flex items-center justify-center min-h-[300px]">
          {item.images?.[0] ? (
            <>
              <img
                src={thumb(item.images[0])}
                alt={item.title}
                loading="lazy"
                className={`w-full object-contain max-h-[300px] transition-opacity duration-500 ${item.images[1] ? "group-hover:opacity-0" : ""}`}
                draggable="false"
                onContextMenu={e => e.preventDefault()}
              />
              {item.images[1] && (
                <img
                  src={thumb(item.images[1])}
                  alt={item.title}
                  loading="lazy"
                  className="absolute inset-0 w-full h-full object-contain opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                  draggable="false"
                  onContextMenu={e => e.preventDefault()}
                />
              )}
              <div className="absolute inset-0 z-10" onContextMenu={e => e.preventDefault()} draggable="false" />
            </>
          ) : (
            <div className="w-full h-48 flex items-center justify-center text-neutral-300">
              <span className="font-serif text-4xl">EV</span>
            </div>
          )}

          {/* Status pill — top left */}
          <div className="absolute top-2 left-2 z-20">
            {isPrisometer ? (
              <div className="flex items-center gap-1 px-2 py-0.5 bg-black/75 text-white text-[9px] font-bold tracking-wide">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                PRI$OMETER™
              </div>
            ) : item.status === "buy_now" ? (
              <div className="flex items-center gap-1 px-2 py-0.5 bg-black/75 text-white text-[9px] font-bold tracking-wide">
                <span className="w-1.5 h-1.5 rounded-full bg-[#d43d2a] animate-pulse shrink-0" />
                Buy Now
              </div>
            ) : item.status === "first_bids" ? (
              <div className="px-2 py-0.5 bg-white/90 text-foreground text-[9px] font-bold tracking-wide">
                1stBid$ Preview
              </div>
            ) : null}
          </div>
        </div>

        {/* ── INFO BELOW IMAGE — Sotheby's style ───── */}
        <div className="pt-3 pb-2">

          {/* Title row with watchlist heart */}
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-serif text-sm font-semibold text-neutral-900 leading-snug line-clamp-2 flex-1">
              {item.title}
            </h3>
            <button
              className="shrink-0 mt-0.5"
              onClick={handleWatchlist}
            >
              <Heart className={`w-4 h-4 transition-colors ${isSaved ? "fill-neutral-800 text-neutral-800" : "text-neutral-400 hover:text-neutral-700"}`} />
            </button>
          </div>

          {/* Price line — one number a buyer can act on, with time left beside it */}
          {(() => {
            const money = (n) => `$${Math.floor(n || 0).toLocaleString("en-US")}`;
            const hasBid = item.highest_bid > 0;
            const bidCount = item.bid_count > 0 ? ` · ${item.bid_count} ${item.bid_count === 1 ? "bid" : "bids"}` : "";
            const estimate = item.estimated_low > 0
              ? (item.estimated_high > item.estimated_low ? `Est. ${money(item.estimated_low)}–${money(item.estimated_high)}` : `Est. ${money(item.estimated_low)}`)
              : null;

            let label, amount, ticking = false;
            if (isPrisometer) {
              label = "Live price"; amount = livePrice; ticking = !item.make_it_mine_active;
            } else if (item.status === "buy_now") {
              label = "Buy now"; amount = item.prisometer_start_price;
            } else if (hasBid) {
              label = "High bid"; amount = item.highest_bid;
            } else if (item.estimated_low > 0) {
              label = "Opening bid"; amount = item.estimated_low;
            }
            const secondary = isPrisometer || item.status === "buy_now"
              ? (hasBid ? `High bid ${money(item.highest_bid)}${bidCount}` : estimate)
              : (hasBid ? `${bidCount.replace(" · ", "")}${estimate ? ` · ${estimate}` : ""}` : estimate);

            return (
              <div className="mt-2">
                <div className="flex items-baseline justify-between gap-2">
                  {amount ? (
                    <p className="flex items-baseline gap-1.5 min-w-0">
                      <span className="text-[11px] text-neutral-500">{label}</span>
                      <span className="font-price tabular-nums text-base font-semibold text-neutral-900">
                        {money(amount)}
                        {ticking && (
                          <span className="text-primary animate-price-tick">
                            .{Math.floor((amount % 1) * 100).toString().padStart(2, "0")}
                          </span>
                        )}
                      </span>
                    </p>
                  ) : <span />}
                  {countdown && (
                    <span className="text-[11px] text-neutral-500 tabular-nums shrink-0">{countdown}</span>
                  )}
                </div>
                {secondary && (
                  <p className="text-[11px] text-neutral-500 mt-0.5 truncate">{secondary}</p>
                )}
              </div>
            );
          })()}
        </div>
      </motion.div>
  );
}