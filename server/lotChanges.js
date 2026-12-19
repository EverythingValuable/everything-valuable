// Changes to a live lot's description after someone has bid.
// Every such change is recorded (old and new wording), bidders who bid before it may withdraw their
// bids for 48 hours (or until the stage ends, whichever is first), and a change late in a stage makes
// sure at least 24 hours of that stage remain so bidders can react.

export const WATCHED = [
  ['title', 'Title'],
  ['description', 'Description'],
  ['maker', 'Maker or artist'],
  ['period', 'Date or period'],
  ['style', 'Style'],
  ['condition', 'Condition'],
  ['condition_notes', 'Condition notes'],
  ['dimensions', 'Dimensions'],
  ['provenance', 'Provenance'],
];

export const RETRACT_HOURS = 48;
export const MIN_STAGE_HOURS_AFTER_CHANGE = 24;
const MERGE_MINUTES = 30; // edits close together count as one change

const LIVE = ['first_bids', 'buy_now', 'prisometer'];
const H = 3600000;
const norm = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const STAGE_END = { first_bids: 'first_bids_end', buy_now: 'phase_2_end' };

export const hasBids = (item) => item.bid_count > 0 || item.highest_bid > 0;

// Which watched fields this patch really changes (ignoring spacing)
export function changedFields(cur, patch) {
  return WATCHED.filter(([k]) => k in patch && norm(patch[k]) !== norm(cur[k]))
    .map(([field, label]) => ({ field, label, before: norm(cur[field]), after: norm(patch[field]) }));
}

// When the current stage ends, if it has a fixed end (the PRI$OMETER drop doesn't)
export function stageEnd(item) {
  const k = STAGE_END[item.status];
  const t = k && item[k] ? new Date(item[k]).getTime() : 0;
  return t && !Number.isNaN(t) ? t : null;
}

// Extra fields for the lot itself: a late change keeps at least 24 hours on the clock
export function stagePush(item, now) {
  const k = STAGE_END[item.status];
  const end = stageEnd(item);
  if (!k || !end) return {};
  const min = now + MIN_STAGE_HOURS_AFTER_CHANGE * H;
  return end < min ? { [k]: new Date(min).toISOString() } : {};
}

export function retractUntil(item, now) {
  const end = stageEnd(item);
  const until = now + RETRACT_HOURS * H;
  return new Date(end ? Math.min(until, end) : until).toISOString();
}

// Called on every write to a lot. Returns the extra fields to save on the lot (or {}).
export async function recordLotChange(s, cur, patch, now = Date.now()) {
  if (!LIVE.includes(cur.status) || !hasBids(cur)) return {};
  const changes = changedFields(cur, patch);
  if (!changes.length) return {};
  const push = stagePush(cur, now);
  const after = { ...cur, ...push };
  const at = new Date(now).toISOString();

  // Several saves within a few minutes are one change: keep the first "before", take the latest "after"
  const [last] = await s.filter('LotUpdate', { item_id: cur.id }, '-created_date');
  if (last && now - new Date(last.changed_at).getTime() < MERGE_MINUTES * 60000) {
    const merged = [...last.changes];
    for (const c of changes) {
      const i = merged.findIndex((m) => m.field === c.field);
      if (i >= 0) merged[i] = { ...merged[i], after: c.after };
      else merged.push(c);
    }
    const real = merged.filter((m) => m.before !== m.after);
    await s.update('LotUpdate', last.id, { changes: real, changed_at: at, retract_until: retractUntil(after, now) });
  } else {
    await s.create('LotUpdate', {
      item_id: cur.id,
      seller_email: cur.seller_email,
      changes,
      changed_at: at,
      retract_until: retractUntil(after, now),
    }, cur.seller_email || null);
  }
  return { ...push, description_changed_at: at };
}

// The bids this buyer may still withdraw on this lot: placed before an open change
export function retractable(updates, bids, email, now = Date.now()) {
  const open = updates.filter((u) => new Date(u.retract_until).getTime() > now);
  if (!open.length || !email) return [];
  const latest = open.reduce((a, b) => (new Date(a.changed_at) > new Date(b.changed_at) ? a : b));
  const cutoff = new Date(latest.changed_at).getTime();
  return bids.filter((b) => b.bidder_email === email && b.status !== 'retracted' && b.status !== 'lost'
    && new Date(b.created_date).getTime() < cutoff);
}
