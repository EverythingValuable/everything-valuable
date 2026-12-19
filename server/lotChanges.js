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
const MERGE_MINUTES = 30; // edits close together are one change on the lot page

const LIVE = ['first_bids', 'buy_now', 'prisometer'];
import { hourMs } from '../src/lib/timing.js';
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
  const min = now + MIN_STAGE_HOURS_AFTER_CHANGE * hourMs(item);
  return end < min ? { [k]: new Date(min).toISOString() } : {};
}

export function retractUntil(item, now) {
  const end = stageEnd(item);
  const until = now + RETRACT_HOURS * hourMs(item);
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
    const updated = await s.update('LotUpdate', last.id, { changes: real, changed_at: at, retract_until: retractUntil(after, now) });
    // Each save on a live lot is deliberate (the seller confirms it), so followers hear about it
    return { ...push, description_changed_at: at, notify: real.length ? updated : null };
  }
  {
    const created = await s.create('LotUpdate', {
      item_id: cur.id,
      seller_email: cur.seller_email,
      changes,
      changed_at: at,
      retract_until: retractUntil(after, now),
    }, cur.seller_email || null);
    return { ...push, description_changed_at: at, notify: created };
  }
}

// Emails everyone following the lot: bidders (who may withdraw) and those who saved it
export async function notifyLotChange(db, s, item, update) {
  const { deliver, lotLink } = await import('./mailer.js');
  const bids = (await s.filter('Bid', { item_id: item.id })).filter((b) => !['retracted', 'lost'].includes(b.status));
  const bidders = new Set(bids.map((b) => b.bidder_email).filter(Boolean));
  const savers = (await s.filter('WatchlistItem', { item_id: item.id })).map((w) => w.user_email).filter(Boolean);
  const everyone = new Set([...bidders, ...savers]);
  everyone.delete(item.seller_email);
  const until = new Date(update.retract_until).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  const what = update.changes.map((c) => `${c.label}\nWas: ${c.before || '(empty)'}\nNow: ${c.after || '(empty)'}`).join('\n\n');
  for (const to of everyone) {
    const bid = bidders.has(to);
    await deliver(db, {
      to,
      kind: 'lot_changed',
      subject: `The description of "${item.title}" changed`,
      body: `The seller changed the description of an item you ${bid ? 'bid on' : 'saved'}: "${item.title}".\n\n${what}\n\n`
        + (bid ? `Because you bid before this change, you can withdraw your bid until ${until}. Open the item to review it or withdraw: ${lotLink(item.id)}`
          : `See the item: ${lotLink(item.id)}`),
    });
  }
  return everyone.size;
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
