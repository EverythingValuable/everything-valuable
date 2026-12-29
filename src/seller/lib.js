// Shared rules and labels for the seller workspace. The price rules mirror server/pricing.js.

export const num = (v) => Number(String(v ?? "").replace(/[^0-9.]/g, "")) || 0;
export const money = (v) => (v || v === 0 ? "$" + Math.round(Number(v)).toLocaleString("en-US") : "");
export const moneyOrDash = (v) => (Number(v) > 0 ? money(v) : "—");
export const imageOf = (item) => {
  const first = (item?.images || [])[0];
  return typeof first === "string" ? first : first?.url || "";
};

export function priceProblem(lot) {
  const open = num(lot.opening_bid), price = num(lot.prisometer_start_price), reserve = num(lot.reserve_price);
  if (!open && !price && !reserve) return "Needs prices";
  const missing = [!open && "opening bid", !price && "PRI$OMETER price", !reserve && "reserve"].filter(Boolean);
  if (missing.length === 1) return `Needs ${missing[0] === "opening bid" ? "an" : "a"} ${missing[0]}`;
  if (missing.length > 1) return `Needs ${missing.length} prices`;
  if (reserve > price) return "Reserve is above the PRI$OMETER price";
  if (open > reserve) return "Opening bid is above the reserve";
  if (open >= price) return "No room to bid under the PRI$OMETER price";
  return null;
}

export function publishProblems(lot) {
  const out = [];
  if (!String(lot.title || "").trim()) out.push("Needs a title");
  if (!(lot.images || []).length) out.push("Needs a photo");
  const p = priceProblem(lot);
  if (p) out.push(p);
  return out;
}

// Prices lock as soon as a lot goes live
export const pricesLocked = (item) => ["first_bids", "buy_now", "prisometer", "pending_review", "sold"].includes(item.status);
export const openingLocked = pricesLocked;

export const STATUS = {
  draft: { label: "Draft", tone: "draft" },
  scheduled: { label: "Scheduled", tone: "plain" },
  first_bids: { label: "1stBid$ Preview", tone: "plain" },
  buy_now: { label: "Make It Mine", tone: "live" },
  prisometer: { label: "PRI$OMETER", tone: "live" },
  pending_review: { label: "Under review", tone: "amber" },
  sold: { label: "Sold", tone: "green" },
  unsold: { label: "Didn’t sell", tone: "plain" },
  declined: { label: "Withdrawn", tone: "plain" },
  withdrawn: { label: "Taken down by Everything Valuable", tone: "amber" },
};

export const STATUS_TABS = [
  ["all", "All"], ["draft", "Drafts"], ["scheduled", "Scheduled"], ["first_bids", "1stBid$ Preview"],
  ["buy_now", "Make It Mine"], ["prisometer", "PRI$OMETER"], ["pending_review", "Under review"],
  ["sold", "Sold"], ["unsold", "Didn’t sell"], ["withdrawn", "Taken down"],
];

export const LIVE = ["first_bids", "buy_now", "prisometer"];

function span(ms) {
  if (ms <= 0) return "Ending";
  const m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m % 60}m`;
  return `${m}m`;
}

// What the "Ends" column says. The PRI$OMETER end is never shown (not even here, to keep one habit).
export function endsLabel(item, now = Date.now()) {
  const at = (v) => (v ? new Date(v).getTime() : 0);
  if (item.status === "first_bids" && at(item.first_bids_end)) return span(at(item.first_bids_end) - now);
  if (item.status === "buy_now" && at(item.phase_2_end)) return span(at(item.phase_2_end) - now);
  if (item.status === "prisometer") return "Moving";
  if (item.status === "scheduled" && at(item.first_bids_start)) return "Starts " + new Date(item.first_bids_start).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  if (item.status === "draft") return "Not live";
  return "";
}


export const fees = (price) => {
  const fee = Math.round((price * 0.1 + 30) * 100) / 100;
  const credit = Math.round(fee * 50) / 100;
  return { fee, credit, receive: Math.round((price - credit) * 100) / 100 };
};

export const howSold = (item) => ({
  bid: item.status === "sold" && item.prisometer_activated_at ? "PRI$OMETER" : "Preview bid",
  make_it_mine: "Make It Mine",
  seller_accepted: "Accepted offer",
}[item.sold_via] || "—");

// The Everything Valuable item ID (EV-100001). LiveAuctioneers lot numbers and the seller's own
// inventory numbers stay on the item for reference only.
export const itemNo = (item) => item?.ev_id || "";

// Calls a server function in batches (each request has a cap on database work) and adds up the results
export async function inBatches(invoke, name, ids, extra = {}, size = 20, onProgress) {
  const total = { published: [], scheduled: [], skipped: [], deleted: 0, kept: [] };
  for (let k = 0; k < ids.length; k += size) {
    onProgress?.(Math.min(k + size, ids.length), ids.length);
    const r = (await invoke(name, { ...extra, ids: ids.slice(k, k + size) })).data || {};
    for (const key of ["published", "scheduled", "skipped", "kept"]) total[key].push(...(r[key] || []));
    total.deleted += r.deleted || 0;
  }
  return total;
}

// The buyer's fee: declined and waiting (48 hours), or the sale was cancelled because it wasn't paid
export const feeHeld = (i) => i.status === "sold" && i.fee_status === "failed";
export const saleCancelled = (i) => i.status === "unsold" && i.sale_cancelled_reason === "buyer_fee_unpaid" && Date.now() - new Date(i.sale_cancelled_at || 0).getTime() < 14 * 864e5;
// An offer the seller didn't answer within 48 hours
export const offerExpired = (i) => i.status === "unsold" && !!i.offer_expired_at && Date.now() - new Date(i.offer_expired_at).getTime() < 14 * 864e5;
export const dueLabel = (iso) => new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
