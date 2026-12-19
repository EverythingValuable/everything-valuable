import { hourMs } from "./timing.js";
// The PRI$OMETER's moving price, in one place.
//
// Buyers never get the floor, the reserve or how long the PRI$OMETER runs (those would give
// away the reserve and the end time). The server sends only how fast the price moves
// (prisometer_drop_per_hour), and keeps current_price up to date. Sellers and admins
// get the full listing, so for them the price can also stop exactly at the floor.

function model(item) {
  const start = item.prisometer_start_price || 0;
  if (item.prisometer_drop_per_hour != null) {
    return { start, ratePerMs: item.prisometer_drop_per_hour / hourMs(item), floor: item.prisometer_floor_price ?? null };
  }
  const hours = Number(item.prisometer_run_hours) || Number(item.prisometer_duration_hours);
  if (hours) {
    const reserve = item.reserve_price || start * 0.5;
    const below = item.below_reserve_percent || 10;
    const floor = reserve * (1 - below / 100);
    return { start, ratePerMs: (start - floor) / (hours * hourMs(item)), floor };
  }
  return null;
}

// True while the price is moving on its own
export function isTicking(item) {
  return !!item && item.status === "prisometer" && !item.make_it_mine_active && !!item.prisometer_activated_at && !!model(item);
}

// The price a buyer sees right now
export function livePriceAt(item, now = Date.now()) {
  if (!item) return 0;
  const fallback = item.current_price || item.prisometer_start_price || 0;
  if (!isTicking(item)) return fallback;
  const m = model(item);
  const elapsed = Math.max(0, now - new Date(item.prisometer_activated_at).getTime());
  let price = m.start - m.ratePerMs * elapsed;
  if (m.floor != null) price = Math.max(price, m.floor);
  return Math.max(price, 0.01);
}
