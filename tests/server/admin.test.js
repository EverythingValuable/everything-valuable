import { expect, test } from 'bun:test';
import { makeD1 } from './d1shim.js';
import { handle } from '../../server/router.js';
import { store } from '../../server/store.js';

const env = { DB: makeD1() };
const jar = {};
async function call(who, method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (jar[who]) headers.Cookie = jar[who];
  const res = await handle(new Request('https://ev.test/api/' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env, { waitUntil() {} });
  const sc = res.headers.get('Set-Cookie'); if (sc) jar[who] = sc.split(';')[0];
  let data; try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data };
}

test('support tickets, replies, take-downs and suspensions', async () => {
  await call('anon', 'POST', 'setup', { ev_password: 'ev-password-123', gallery_password: 'ch-password-123' });
  await call('ev', 'POST', 'auth/login', { email: 'info@everythingvaluable.com', password: 'ev-password-123' });
  await call('ch', 'POST', 'auth/login', { email: 'info@collectivehudson.com', password: 'ch-password-123' });
  await call('b', 'POST', 'auth/register', { email: 'buyer@example.com', password: 'buyer-password-1', full_name: 'Bea Buyer' });
  const s = store(env.DB);

  // A buyer writes in: EV gets a notice, the buyer a confirmation
  const t = (await call('b', 'POST', 'entities/SupportTicket', { user_email: 'buyer@example.com', user_name: 'Bea', category: 'payment_issue', subject: 'Card question', description: 'Why was I charged?', status: 'open', priority: 'medium' })).data;
  let mail = await s.all('EmailLog');
  expect(mail.some((m) => m.to === 'info@everythingvaluable.com' && m.kind === 'ticket_new' && m.reply_to === 'buyer@example.com')).toBe(true);
  expect(mail.some((m) => m.to === 'buyer@example.com' && m.kind === 'ticket_received')).toBe(true);

  // Only an admin can answer
  expect((await call('b', 'POST', 'admin/ticket', { id: t.id, reply: 'hi' })).status).toBe(403);
  let r = await call('ev', 'POST', 'admin/ticket', { id: t.id, reply: 'It was the service fee.', note: 'Checked the fee record' });
  expect(r.data.status).toBe('waiting_on_user');
  expect(r.data.thread.map((m) => m.from)).toEqual(['ev', 'note']);
  mail = await s.all('EmailLog');
  const reply = mail.find((m) => m.kind === 'ticket_reply');
  expect(reply.to).toBe('buyer@example.com');
  expect(reply.body).toContain('It was the service fee.');
  expect(reply.body).not.toContain('Checked the fee record');
  r = await call('ev', 'POST', 'admin/ticket', { id: t.id, status: 'resolved' });
  expect(r.data.status).toBe('resolved');
  expect(r.data.resolved_at).toBeTruthy();

  // Taking down a live lot cancels its bids and tells the seller and bidders
  const item = await s.create('Item', { title: 'Brass lamp', seller_email: 'info@collectivehudson.com', status: 'first_bids', opening_bid: 100, reserve_price: 200, prisometer_start_price: 400, highest_bid: 150, highest_bidder_email: 'buyer@example.com', bid_count: 1 }, 'x');
  await s.create('Bid', { item_id: item.id, bidder_email: 'buyer@example.com', amount: 150, status: 'active' }, 'x');
  expect((await call('ev', 'POST', 'admin/take-down', { id: item.id })).status).toBe(400); // a reason is required
  r = await call('ev', 'POST', 'admin/take-down', { id: item.id, reason: 'Not as described' });
  expect(r.data.bids_cancelled).toBe(1);
  const after = await s.get('Item', item.id);
  expect(after.status).toBe('withdrawn');
  expect(after.highest_bid).toBe(0);
  expect((await s.filter('Bid', { item_id: item.id }))[0].status).toBe('void');
  mail = await s.all('EmailLog');
  expect(mail.some((m) => m.kind === 'lot_taken_down' && m.to === 'info@collectivehudson.com' && m.body.includes('Not as described'))).toBe(true);
  expect(mail.some((m) => m.kind === 'lot_taken_down_bidder' && m.to === 'buyer@example.com')).toBe(true);
  expect((await s.all('AdminLog')).some((l) => l.action_type === 'listing_removed')).toBe(true);
  expect((await call('ev', 'POST', 'admin/take-down', { id: item.id, reason: 'again' })).status).toBe(400);

  // Health is admin-only
  expect((await call('b', 'GET', 'admin/health')).status).toBe(403);
  r = await call('ev', 'GET', 'admin/health');
  expect(r.data.email_24h.total).toBeGreaterThan(0);

  // Suspending signs the buyer out at once
  const [bea] = await s.filter('User', { email: 'buyer@example.com' });
  r = await call('ev', 'POST', 'functions/adminUpdateUser', { target_user_id: bea.id, updates: { account_status: 'suspended' }, reason: 'test' });
  expect(r.data.success).toBe(true);
  expect((await call('b', 'GET', 'auth/me')).data?.email).toBeUndefined();
});

test('messages go between a buyer and the item’s seller, with an email; price alerts fire once', async () => {
  const { firePriceAlerts } = await import('../../server/notify.js');
  const s = store(env.DB);
  await call('b2', 'POST', 'auth/register', { email: 'ask@example.com', password: 'buyer-password-2', full_name: 'Ask Er' });
  const item = await s.create('Item', { title: 'Silver tray', seller_email: 'info@collectivehudson.com', status: 'buy_now', opening_bid: 100, reserve_price: 300, prisometer_start_price: 500 }, 'x');
  // To someone who isn't the seller: refused
  expect((await call('b2', 'POST', 'entities/Message', { item_id: item.id, recipient_email: 'stranger@example.com', body: 'hi' })).status).toBe(400);
  expect((await call('b2', 'POST', 'entities/Message', { item_id: item.id, recipient_email: 'info@collectivehudson.com', body: '  ' })).status).toBe(400);
  let r = await call('b2', 'POST', 'entities/Message', { item_id: item.id, recipient_email: 'info@collectivehudson.com', body: 'Is it marked?', sender_name: 'Ask Er' });
  expect(r.status).toBe(200);
  expect(r.data.sender_email).toBe('ask@example.com');
  let mail = (await s.all('EmailLog')).filter((m) => m.kind === 'message');
  expect(mail.length).toBe(1);
  expect(mail[0].to).toBe('info@collectivehudson.com');
  expect(mail[0].body).toContain('Is it marked?');
  expect(mail[0].body).toContain('/seller/messages');
  expect(mail[0].body).not.toContain('ask@example.com');
  // The seller answers; the buyer is told and sent to their message center
  r = await call('ch', 'POST', 'entities/Message', { item_id: item.id, recipient_email: 'ask@example.com', body: 'Yes, Gorham.' });
  expect(r.status).toBe(200);
  mail = (await s.all('EmailLog')).filter((m) => m.kind === 'message');
  expect(mail[1].to).toBe('ask@example.com');
  expect(mail[1].body).toContain('/buyer?view=messages');

  // A price alert at or above the asking price fires as soon as Make It Mine is open, and only once
  await s.create('PriceAlert', { item_id: item.id, user_email: 'ask@example.com', target_price: 500, status: 'active' }, 'ask@example.com');
  await s.create('PriceAlert', { item_id: item.id, user_email: 'ask@example.com', target_price: 200, status: 'active' }, 'ask@example.com');
  expect(await firePriceAlerts(env.DB, s)).toBe(1);
  expect(await firePriceAlerts(env.DB, s)).toBe(0);
  const alerts = await s.filter('PriceAlert', { item_id: item.id });
  expect(alerts.map((a) => a.status).sort()).toEqual(['active', 'triggered']);
  expect((await s.all('EmailLog')).filter((m) => m.kind === 'price_alert').length).toBe(1);
});

test('change password, seller email switches, and the reminder before a preview ends', async () => {
  const { previewReminders } = await import('../../server/notify.js');
  const { deliver } = await import('../../server/mailer.js');
  const s = store(env.DB);
  // Change password: needs the current one, signs in with the new one after
  expect((await call('b2', 'POST', 'auth/password', { current: 'wrong', password: 'new-password-9' })).status).toBe(400);
  expect((await call('b2', 'POST', 'auth/password', { current: 'buyer-password-2', password: 'short' })).status).toBe(400);
  expect((await call('b2', 'POST', 'auth/password', { current: 'buyer-password-2', password: 'new-password-9' })).data.success).toBe(true);
  expect((await call('b2', 'GET', 'auth/me')).data.email).toBe('ask@example.com'); // still signed in here
  expect((await call('x', 'POST', 'auth/login', { email: 'ask@example.com', password: 'buyer-password-2' })).status).toBe(401);
  expect((await call('x', 'POST', 'auth/login', { email: 'ask@example.com', password: 'new-password-9' })).status).toBe(200);
  expect((await s.all('EmailLog')).some((m) => m.kind === 'password_changed' && m.to === 'ask@example.com')).toBe(true);

  // A seller who switched "a lot sells" off doesn't get that email; other emails still go
  const [profile] = await s.filter('SellerProfile', { user_email: 'info@collectivehudson.com' });
  await s.update('SellerProfile', profile.id, { notify_sold: false });
  expect((await deliver(env.DB, { to: 'info@collectivehudson.com', subject: 'Sold', body: 'x', pref: 'notify_sold' })).skipped).toBe('notify_sold');
  expect((await deliver(env.DB, { to: 'info@collectivehudson.com', subject: 'Offer', body: 'x', pref: 'notify_offer' })).skipped).toBeUndefined();

  // Reminder: a day before the preview ends, to the bidder and the saver, never the seller, and only once
  const now = Date.now(), H = 3600000;
  const item = await s.create('Item', { title: 'Jade bowl', seller_email: 'info@collectivehudson.com', status: 'first_bids', opening_bid: 100, prisometer_start_price: 900,
    first_bids_start: new Date(now - 48 * H).toISOString(), first_bids_end: new Date(now + 30 * H).toISOString(), highest_bid: 250, highest_bidder_email: 'ask@example.com' }, 'x');
  await s.create('Bid', { item_id: item.id, bidder_email: 'ask@example.com', amount: 250, status: 'active' }, 'x');
  await s.create('WatchlistItem', { item_id: item.id, user_email: 'buyer@example.com' }, 'x');
  await s.create('WatchlistItem', { item_id: item.id, user_email: 'info@collectivehudson.com' }, 'x');
  expect(await previewReminders(env.DB, s, now)).toBe(0); // 30 hours out: too early
  expect(await previewReminders(env.DB, s, now + 7 * H)).toBe(2);
  expect(await previewReminders(env.DB, s, now + 8 * H)).toBe(0);
  const mail = (await s.all('EmailLog')).filter((m) => m.kind === 'preview_ending');
  expect(mail.map((m) => m.to).sort()).toEqual(['ask@example.com', 'buyer@example.com']);
  expect(mail.find((m) => m.to === 'ask@example.com').body).toContain("You're the high bidder at $250");
  expect(mail[0].body).toContain('about 23 hours');
});

test('the clock endpoint runs the sale clock and gives nothing away', async () => {
  const s = store(env.DB);
  await s.setMeta('last_tick', 0);
  let r = await call('anon2', 'POST', 'tick');
  expect(r.data).toEqual({ ok: true, ran: true });
  r = await call('anon2', 'POST', 'tick'); // within the same minute: nothing to do
  expect(r.data).toEqual({ ok: true, ran: false });
});
