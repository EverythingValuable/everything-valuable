// Emails that follow something a person did or asked for: a new message between a buyer and a seller,
// and a price alert reaching its target.

import { deliver, SITE, lotLink, money } from './mailer.js';
import { floorPrice, dropPerHour } from './permissions.js';
import { livePriceAt } from '../src/lib/prisometer.js';
import { hourMs } from '../src/lib/timing.js';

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
  if (!toSeller) {
    const [profile] = await s.filter('SellerProfile', { user_email: m.sender_email });
    if (profile?.display_name) from = profile.display_name;
  }
  const about = item ? ` about "${item.title}"` : '';
  await deliver(db, {
    to: m.recipient_email, kind: 'message', pref: toSeller ? 'notify_question' : null,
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

// A day before a 1stBid$ Preview ends, tell everyone who bid on the item or saved it. Once per item.
// (A short preview gets its reminder at the halfway point instead; a test item's day is 24 minutes.)
export async function previewReminders(db, s, now = Date.now()) {
  let sent = 0;
  for (const item of await s.filter('Item', { status: 'first_bids' })) {
    if (item.ending_reminder_at || !item.first_bids_end) continue;
    const end = new Date(item.first_bids_end).getTime();
    const start = new Date(item.first_bids_start || item.created_date).getTime();
    const lead = Math.min(24 * hourMs(item), (end - start) / 2);
    if (!(end > now) || end - now > lead) continue;
    await s.update('Item', item.id, { ending_reminder_at: new Date(now).toISOString() });
    const bids = (await s.filter('Bid', { item_id: item.id })).filter((b) => !['retracted', 'void'].includes(b.status));
    const saves = await s.filter('WatchlistItem', { item_id: item.id });
    const people = new Set([...bids.map((b) => b.bidder_email), ...saves.map((w) => w.user_email)].filter(Boolean).map((e) => String(e).toLowerCase()));
    people.delete(String(item.seller_email || '').toLowerCase());
    const hours = Math.max(1, Math.round((end - now) / hourMs(item)));
    const left = hours >= 2 ? `about ${hours} hours` : 'about an hour';
    const asking = money(item.prisometer_start_price);
    for (const email of people) {
      const mine = bids.filter((b) => String(b.bidder_email).toLowerCase() === email).reduce((m, b) => Math.max(m, Number(b.amount) || 0), 0);
      const high = String(item.highest_bidder_email || '').toLowerCase() === email;
      const where = high ? `You're the high bidder at ${money(item.highest_bid)}.`
        : mine ? `Your bid of ${money(mine)} has been passed; the high bid is ${money(item.highest_bid)}.`
        : item.highest_bid > 0 ? `The high bid is ${money(item.highest_bid)}.` : `Nobody has bid yet. The opening bid is ${money(item.opening_bid)}.`;
      await deliver(db, {
        to: email, kind: 'preview_ending',
        subject: `Ending soon: ${item.title}`,
        body: `The 1stBid$ Preview for "${item.title}" ends in ${left}. ${where}\n\n`
          + `If the high bid is at or above the asking price of ${asking} when the preview ends, that bidder wins. If not, Make It Mine opens at ${asking}.\n\n${lotLink(item.id)}`,
      }, 'system');
      sent++;
    }
  }
  return sent;
}

// The seller's daily summary (Account > Notifications), once a day after 8am New York time.
// It lists only what happened or needs them; a quiet day sends nothing.
const nyParts = (ms) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
};
export async function dailySummaries(db, s, now = Date.now()) {
  const { day, hour } = nyParts(now);
  if (hour < 8) return 0;
  // The whole job runs once a day; each seller is also marked, so a failure part-way never sends twice
  if ((await s.getMeta('daily_summary_day')) === day) return 0;
  const sellers = (await s.filter('SellerProfile', {})).filter((p) => p.notify_daily === true && p.user_email && p.daily_summary_day !== day);
  let sent = 0;
  if (sellers.length) {
    const [items, bids, messages, invoices] = await Promise.all([s.all('Item'), s.all('Bid'), s.all('Message'), s.all('Invoice')]);
    const since = now - 24 * 3600000;
    const after = (iso) => iso && new Date(iso).getTime() >= since;
    for (const p of sellers) {
      const email = String(p.user_email).toLowerCase();
      const mine = items.filter((i) => String(i.seller_email || '').toLowerCase() === email);
      const ids = new Set(mine.map((i) => i.id));
      const live = mine.filter((i) => ['first_bids', 'buy_now', 'prisometer'].includes(i.status));
      const newBids = bids.filter((b) => ids.has(b.item_id) && after(b.created_date) && !['retracted', 'void'].includes(b.status));
      const bidItems = new Set(newBids.map((b) => b.item_id)).size;
      const sold = mine.filter((i) => i.status === 'sold' && after(i.updated_date));
      const offers = mine.filter((i) => i.status === 'pending_review');
      const ending = live.filter((i) => i.status === 'first_bids' && i.first_bids_end && new Date(i.first_bids_end).getTime() > now && new Date(i.first_bids_end).getTime() - now <= 24 * 3600000);
      const reported = invoices.filter((v) => String(v.seller_email || '').toLowerCase() === email && v.status === 'payment_reported');
      // A conversation waits for a reply when its newest message came from the other side
      const last = new Map();
      for (const m of messages) {
        const from = String(m.sender_email || '').toLowerCase(), to = String(m.recipient_email || '').toLowerCase();
        if (from !== email && to !== email) continue;
        const key = `${m.item_id || ''}|${from === email ? to : from}`;
        if (!last.has(key) || new Date(m.created_date) > new Date(last.get(key).created_date)) last.set(key, m);
      }
      const waiting = [...last.values()].filter((m) => String(m.sender_email || '').toLowerCase() !== email).length;

      const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
      const lines = [];
      if (offers.length) lines.push(`${n(offers.length, 'offer under your reserve is', 'offers under your reserve are')} waiting for your decision. An offer ends if you don't answer within 48 hours.`);
      if (waiting) lines.push(`${n(waiting, 'buyer question is', 'buyer questions are')} waiting for a reply.`);
      if (reported.length) lines.push(`${n(reported.length, 'buyer says they have', 'buyers say they have')} paid an invoice. Mark it paid once the money arrives.`);
      if (sold.length) lines.push(`${n(sold.length, 'item', 'items')} sold in the last day: ${sold.slice(0, 5).map((i) => `"${i.title}" for ${money(i.sold_price)}`).join(', ')}${sold.length > 5 ? ', and more' : ''}.`);
      if (newBids.length) lines.push(`${n(newBids.length, 'new bid', 'new bids')} on ${n(bidItems, 'item', 'items')} in the last day.`);
      if (ending.length) lines.push(`${n(ending.length, '1stBid$ Preview ends', '1stBid$ Previews end')} in the next day.`);
      await s.update('SellerProfile', p.id, { daily_summary_day: day });
      if (!lines.length) continue;
      await deliver(db, {
        to: p.user_email, kind: 'daily_summary',
        subject: 'Your Everything Valuable summary',
        body: `Here is where things stand${p.display_name ? ` for ${p.display_name}` : ''}.\n\n${lines.map((l) => `- ${l}`).join('\n')}\n\n${live.length ? `${n(live.length, 'item is', 'items are')} live right now.\n\n` : ''}Open your workspace: ${SITE}/seller\n\nYou get this once a day when there is something to report. Turn it off under Account, Notifications.`,
      }, 'system');
      sent++;
    }
  }
  await s.setMeta('daily_summary_day', day);
  return sent;
}
