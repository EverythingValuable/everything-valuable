// Emails that follow something a person did or asked for: a new message between a buyer and a seller,
// and a price alert reaching its target.

import { deliver, SITE, lotLink, money } from './mailer.js';
import { floorPrice, dropPerHour } from './permissions.js';
import { livePriceAt } from '../src/lib/prisometer.js';

const firstName = (name, email) => String(name || '').trim().split(/\s+/)[0] || String(email || '').split('@')[0];

// Who may write to whom: about an item, one side has to be its seller. Returns an error to show, or null.
export async function messageProblem(s, user, body) {
  const text = String(body?.body || '').trim();
  if (!text) return 'Write a message first.';
  if (text.length > 4000) return 'That message is too long. Keep it under 4,000 characters.';
  const to = String(body?.recipient_email || '').toLowerCase();
  if (!to || to === String(user.email).toLowerCase()) return 'This message has nobody to go to.';
  if (!body.item_id) return null;
  const item = await s.get('Item', body.item_id);
  if (!item) return 'That item is no longer on the site.';
  const seller = String(item.seller_email || '').toLowerCase();
  if (seller !== to && seller !== String(user.email).toLowerCase()) return 'Messages about an item go between a buyer and its seller.';
  return null;
}

// Tell the other side there's a message waiting. Sellers can turn this off in Account (notify_question).
export async function messageCreated(db, s, m) {
  if (!m?.recipient_email) return;
  const item = m.item_id ? await s.get('Item', m.item_id) : null;
  const toSeller = item && String(item.seller_email).toLowerCase() === String(m.recipient_email).toLowerCase();
  let from = firstName(m.sender_name, m.sender_email);
  if (toSeller) {
    const [profile] = await s.filter('SellerProfile', { user_email: m.recipient_email });
    if (profile && profile.notify_question === false) return;
  } else {
    const [profile] = await s.filter('SellerProfile', { user_email: m.sender_email });
    if (profile?.display_name) from = profile.display_name;
  }
  const about = item ? ` about "${item.title}"` : '';
  await deliver(db, {
    to: m.recipient_email, kind: 'message',
    subject: `${from} sent you a message${item ? `: ${item.title}` : ''}`,
    body: `${from} wrote${about}:\n\n${String(m.body).slice(0, 1500)}\n\nReply on Everything Valuable: ${SITE}${toSeller ? '/seller/messages' : '/buyer?view=messages'}`,
  }, m.sender_email);
}

// Price alerts: when an item's price is at or under what someone asked to hear about, email them once
export async function firePriceAlerts(db, s, now = Date.now()) {
  let sent = 0;
  for (const alert of await s.filter('PriceAlert', { status: 'active' })) {
    const item = await s.get('Item', alert.item_id);
    if (!item) continue;
    if (['sold', 'unsold', 'declined', 'withdrawn'].includes(item.status)) { await s.update('PriceAlert', alert.id, { status: 'ended' }); continue; }
    if (!['buy_now', 'prisometer'].includes(item.status)) continue;
    const price = item.status === 'buy_now' ? Number(item.prisometer_start_price || 0)
      : livePriceAt({ ...item, prisometer_floor_price: floorPrice(item), prisometer_drop_per_hour: dropPerHour(item) }, now);
    if (!(price > 0) || !(price <= Number(alert.target_price))) continue;
    await s.update('PriceAlert', alert.id, { status: 'triggered', triggered_at: new Date(now).toISOString(), triggered_price: Math.round(price * 100) / 100 });
    await deliver(db, {
      to: alert.user_email, kind: 'price_alert',
      subject: `Price alert: ${item.title} is at ${money(Math.floor(price))}`,
      body: `You asked to hear when "${item.title}" reached ${money(alert.target_price)}. It's at ${money(Math.floor(price))} now.\n\n`
        + `You can buy it at the price shown with Make It Mine. ${item.status === 'prisometer' ? "The price keeps dropping, and it never shows when it will stop, so someone else may take it first." : ''}\n\n${lotLink(item.id)}`,
    }, 'system');
    sent++;
  }
  return sent;
}
