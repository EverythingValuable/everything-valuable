// Publish drafts (or relist unsold lots): checks each lot, then starts its 1stBid$ Preview now or at a set time.
import { createClientFromRequest } from '../shim.js';
import { publishProblems } from '../pricing.js';

const json = (body, status = 200) => Response.json(body, { status });
const CAN_PUBLISH = ['draft', 'unsold', 'scheduled', 'declined'];

export default async function handler(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return json({ error: 'Sign in first.' }, 401);
    const { ids = [], startAt = null } = await req.json();
    if (!Array.isArray(ids) || !ids.length) return json({ error: 'Pick at least one lot.' }, 400);
    const now = Date.now();
    const start = startAt ? new Date(startAt).getTime() : now;
    if (Number.isNaN(start)) return json({ error: 'That start time is not a date.' }, 400);
    const goesLive = start <= now + 60000;
    const out = { published: [], scheduled: [], skipped: [] };

    for (const id of ids.slice(0, 500)) {
      const item = await base44.asServiceRole.entities.Item.get(id);
      if (!item || (item.seller_email !== user.email && !['admin', 'super_admin'].includes(user.role))) { out.skipped.push({ id, reason: 'Not found' }); continue; }
      if (!CAN_PUBLISH.includes(item.status)) { out.skipped.push({ id, title: item.title, reason: 'Already live' }); continue; }
      const problems = publishProblems(item);
      if (problems.length) { out.skipped.push({ id, title: item.title, reason: problems[0] }); continue; }
      const p1 = Number(item.first_bids_duration_hours) || 72;
      const begin = goesLive ? now : start;
      await base44.asServiceRole.entities.Item.update(id, {
        status: goesLive ? 'first_bids' : 'scheduled',
        first_bids_start: new Date(begin).toISOString(),
        first_bids_end: new Date(begin + p1 * 3600000).toISOString(),
        phase_2_start: null, phase_2_end: null, prisometer_activated_at: null, prisometer_run_hours: null,
        highest_bid: 0, highest_bidder_email: null, bid_count: 0,
        sold_price: null, sold_to_email: null, sold_via: null,
        pending_offer_amount: null, pending_offer_email: null, pending_offer_via: null,
        make_it_mine_active: false, make_it_mine_buyer: null, make_it_mine_expires: null,
        current_price: item.prisometer_start_price,
        phase_2_duration_hours: Number(item.phase_2_duration_hours) || 72,
        prisometer_duration_hours: Number(item.prisometer_duration_hours) || 72,
        first_bids_duration_hours: p1,
        below_reserve_percent: [10, 15, 20].includes(Number(item.below_reserve_percent)) ? Number(item.below_reserve_percent) : 10,
      });
      (goesLive ? out.published : out.scheduled).push(id);
    }
    return json(out);
  } catch (error) {
    return json({ error: error.message }, 500);
  }
}
