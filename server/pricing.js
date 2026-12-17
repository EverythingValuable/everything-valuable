// One set of price rules for every way a lot is listed or edited.
// Opening bid <= reserve <= PRI$OMETER price, and the opening bid sits under the PRI$OMETER price.
const n = (v) => Number(String(v ?? '').replace(/[^0-9.]/g, '')) || 0;

export function priceProblem(lot) {
  const open = n(lot.opening_bid), price = n(lot.prisometer_start_price), reserve = n(lot.reserve_price);
  if (!open && !price && !reserve) return 'Needs prices';
  const missing = [!open && 'opening bid', !price && 'PRI$OMETER price', !reserve && 'reserve'].filter(Boolean);
  if (missing.length === 1) return `Needs ${missing[0] === 'opening bid' ? 'an' : 'a'} ${missing[0]}`;
  if (missing.length > 1) return `Needs ${missing.length} prices`;
  if (reserve > price) return 'Reserve is above the PRI$OMETER price';
  if (open > reserve) return 'Opening bid is above the reserve';
  if (open >= price) return 'No room to bid under the PRI$OMETER price';
  return null;
}

export function publishProblems(lot) {
  const out = [];
  if (!String(lot.title || '').trim()) out.push('Needs a title');
  if (!(lot.images || []).length) out.push('Needs a photo');
  const p = priceProblem(lot);
  if (p) out.push(p);
  return out;
}

const PRICE_FIELDS = ['opening_bid', 'prisometer_start_price', 'reserve_price', 'below_reserve_percent'];
// Prices lock once Make It Mine opens; the opening bid also locks once someone has bid.
export function priceLockError(cur, patch) {
  const touched = PRICE_FIELDS.filter((k) => k in patch && n(patch[k]) !== n(cur[k]));
  if (!touched.length) return null;
  if (['buy_now', 'prisometer', 'pending_review', 'sold'].includes(cur.status)) return 'Prices are locked once Make It Mine opens.';
  if (touched.includes('opening_bid') && (cur.bid_count > 0 || cur.highest_bid > 0) && cur.status === 'first_bids') return 'The opening bid is locked: this lot already has bids.';
  return null;
}

// A seller changes a lot's status only one way by hand: back to a draft (withdraw), and only while
// nobody has bid and no checkout is running. Publishing, offers and sales go through the server functions.
export function statusChangeError(cur, patch, now = Date.now()) {
  if (!('status' in patch) || patch.status === cur.status) return null;
  if (patch.status !== 'draft') return 'Use Publish to put a lot live. Sales and offers are decided on the Results screen.';
  if (['scheduled', 'unsold', 'declined'].includes(cur.status)) return null;
  const exp = cur.make_it_mine_expires ? new Date(cur.make_it_mine_expires).getTime() : 0;
  const checkout = cur.make_it_mine_active && exp > now;
  if (['first_bids', 'buy_now', 'prisometer'].includes(cur.status) && !(cur.bid_count > 0) && !(cur.highest_bid > 0) && !checkout) return null;
  if (['first_bids', 'buy_now', 'prisometer'].includes(cur.status)) return 'This lot already has bids, so it stays live. Contact Everything Valuable to withdraw it.';
  return 'Sold lots and lots waiting on your decision can’t go back to a draft.';
}

// The PRI$OMETER's real length for one lot. The seller picks a length (say 3 days); when the
// PRI$OMETER starts, the lot quietly gets its own length near it, up to half a day either way
// (a quarter of the length at most, so a 1-day PRI$OMETER moves by 6 hours). Buyers see how fast
// the price moves but never the length, so they can't work the floor (and the reserve) out from the speed.
export function pickRunHours(chosenHours, rand = Math.random) {
  const chosen = Number(chosenHours) || 72;
  const spread = Math.min(12, chosen * 0.25);
  const hours = chosen + (rand() * 2 - 1) * spread;
  return Math.round(hours * 4) / 4; // to the quarter hour
}

// The length the price math uses: the lot's own length once its PRI$OMETER has started
export const runHours = (item) => Number(item.prisometer_run_hours) || Number(item.prisometer_duration_hours) || 0;

// Changing a lot's dates by hand. Drafts and scheduled lots keep a plan (fields below) that applies when
// published. A lot in its preview can move its end, at least an hour out, and once it has bids only later.
// Past the preview, the dates belong to the auction and don't move.
const PHASE_TIMES = ['first_bids_start', 'first_bids_end', 'phase_2_start', 'phase_2_end', 'prisometer_activated_at', 'prisometer_run_hours'];
export function timingChangeError(cur, patch, now = Date.now()) {
  const changed = PHASE_TIMES.filter((k) => k in patch && String(patch[k] ?? '') !== String(cur[k] ?? ''));
  if (!changed.length) return null;
  // Withdrawing to a draft clears them all
  if (patch.status === 'draft' && changed.every((k) => patch[k] == null)) return null;
  if (cur.status === 'first_bids' && changed.length === 1 && changed[0] === 'first_bids_end') {
    const end = new Date(patch.first_bids_end).getTime();
    if (Number.isNaN(end)) return 'That end date isn’t a date.';
    if (end < now + 3600000) return 'The preview has to end at least an hour from now.';
    if ((cur.bid_count > 0 || cur.highest_bid > 0) && end < new Date(cur.first_bids_end).getTime()) return 'This lot has bids, so its preview can only be made longer.';
    if (end - new Date(cur.first_bids_start).getTime() > 120 * 86400000) return 'Keep the preview under four months.';
    return null;
  }
  if (['draft', 'unsold', 'declined'].includes(cur.status) && changed.every((k) => patch[k] == null)) return null;
  return cur.status === 'scheduled' ? 'Use Update schedule to change when a scheduled lot starts.' : 'These dates can’t be changed once Make It Mine opens.';
}
