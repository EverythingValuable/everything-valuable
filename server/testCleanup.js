// Admin › Settings › Clear test data: removes everything test accounts made or touched.
// A record goes if any of its email fields is a test account, or it belongs to a test lot.

import { isTestEmail } from './testMode.js';

const EMAIL_FIELDS = ['email', 'user_email', 'seller_email', 'buyer_email', 'bidder_email', 'sender_email',
  'recipient_email', 'sold_to_email', 'pending_offer_email', 'highest_bidder_email', 'to', 'created_by'];
const KEEP = new Set(['Setting']); // the test inbox setting itself stays

export async function clearTestData(db, s, inbox) {
  const test = (v) => String(v || '').split(/,\s*/).some((e) => isTestEmail(e, inbox));
  const items = (await s.all('Item')).filter((i) => i.is_test || test(i.seller_email));
  const itemIds = new Set(items.map((i) => i.id));
  const { results = [] } = await db.prepare('SELECT DISTINCT entity FROM docs').all();
  const removed = {};
  for (const { entity } of results) {
    if (KEEP.has(entity)) continue;
    for (const d of await s.all(entity)) {
      const mine = entity === 'Item' ? itemIds.has(d.id)
        : itemIds.has(d.item_id) || (d.item_ids || []).some((x) => itemIds.has(x)) || EMAIL_FIELDS.some((k) => test(d[k]));
      if (!mine) continue;
      await s.remove(entity, d.id);
      removed[entity] = (removed[entity] || 0) + 1;
    }
  }
  // Their passwords and sign-ins
  for (const table of ['credentials', 'sessions']) {
    const { results: rows = [] } = await db.prepare(`SELECT email FROM ${table}`).all();
    for (const r of rows) if (isTestEmail(r.email, inbox)) await db.prepare(`DELETE FROM ${table} WHERE email = ?`).bind(r.email).run();
  }
  return { removed, lots: itemIds.size };
}
