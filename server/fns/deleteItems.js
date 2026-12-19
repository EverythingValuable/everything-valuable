// Delete many lots, up to 25 per request (the website sends them in batches). Each lot follows the usual rule: drafts, scheduled and unsold lots,
// and live lots nobody has bid on. Lots with bids or a sale stay and are listed back.
import { createClientFromRequest } from '../shim.js';
import { canDelete } from '../permissions.js';

const json = (body, status = 200) => Response.json(body, { status });

export default async function handler(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return json({ error: 'Sign in first.' }, 401);
    const { ids = [] } = await req.json();
    if (!Array.isArray(ids) || !ids.length) return json({ error: 'Pick at least one item.' }, 400);
    const out = { deleted: 0, kept: [] };
    // Saves and price alerts are read once for the whole batch
    const watches = await base44.asServiceRole.entities.WatchlistItem.list();
    const alerts = await base44.asServiceRole.entities.PriceAlert.list();
    for (const id of ids.slice(0, 25)) {
      const item = await base44.asServiceRole.entities.Item.get(String(id));
      if (!item) continue;
      if (!canDelete('Item', user, item)) {
        if (item.seller_email === user.email) out.kept.push({ id, title: item.title, reason: item.status === 'sold' ? 'Sold' : item.status === 'pending_review' ? 'Waiting on your decision' : 'Has bids' });
        continue;
      }
      for (const w of watches.filter((x) => x.item_id === item.id)) await base44.asServiceRole.entities.WatchlistItem.delete(w.id);
      for (const a of alerts.filter((x) => x.item_id === item.id)) await base44.asServiceRole.entities.PriceAlert.delete(a.id);
      await base44.asServiceRole.entities.Item.delete(item.id);
      out.deleted++;
    }
    return json(out);
  } catch (error) {
    return json({ error: error.message }, 500);
  }
}
