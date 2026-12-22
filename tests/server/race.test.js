import { expect, test } from 'bun:test';
import { makeD1 } from './d1shim.js';
import { handle } from '../../server/router.js';
import { store } from '../../server/store.js';

// Two people acting at the same instant: exactly one of them gets it.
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
const BUYERS = ['a', 'b', 'c', 'd', 'e', 'f'];

test('simultaneous bids of the same amount: one leads, the rest are turned away', async () => {
  await call('anon', 'POST', 'setup', { ev_password: 'ev-password-123', gallery_password: 'ch-password-123' });
  for (const b of BUYERS) await call(b, 'POST', 'auth/register', { email: `${b}@example.com`, password: 'buyer-password-1', full_name: b });
  const s = store(env.DB);
  const item = await s.create('Item', { title: 'Bronze', seller_email: 'info@collectivehudson.com', status: 'first_bids', opening_bid: 100, reserve_price: 200, prisometer_start_price: 400 }, 'x');

  const res = await Promise.all(BUYERS.map((b) => call(b, 'POST', 'functions/placeBid', { itemId: item.id, amount: 100, agreeTerms: true })));
  const won = res.filter((r) => r.status === 200);
  expect(won.length).toBe(1);
  expect(res.filter((r) => r.status === 409).length).toBe(BUYERS.length - 1);
  const after = await s.get('Item', item.id);
  expect(after.highest_bid).toBe(100);
  expect(after.bid_count).toBe(1);
  const winner = BUYERS[res.indexOf(won[0])];
  expect(after.highest_bidder_email).toBe(`${winner}@example.com`);
  const bids = await s.filter('Bid', { item_id: item.id });
  expect(bids.filter((b) => b.status === 'active').length).toBe(1);
  expect(bids.find((b) => b.status === 'active').bidder_email).toBe(`${winner}@example.com`);

  // Different amounts at once: the highest leads, and the count matches the bids that took the lead
  const res2 = await Promise.all(BUYERS.map((b, i) => call(b, 'POST', 'functions/placeBid', { itemId: item.id, amount: 150 + i * 50, agreeTerms: true })));
  const top = await s.get('Item', item.id);
  expect(top.highest_bid).toBe(400);
  expect(top.highest_bidder_email).toBe('f@example.com');
  expect(top.bid_count).toBe(1 + res2.filter((r) => r.status === 200).length);
});

test('simultaneous Make It Mine: one buyer holds it, and only that buyer can finish', async () => {
  const s = store(env.DB);
  const item = await s.create('Item', { title: 'Vase', seller_email: 'info@collectivehudson.com', status: 'buy_now', opening_bid: 100, reserve_price: 200, prisometer_start_price: 400, current_price: 400 }, 'x');
  const res = await Promise.all(BUYERS.map((b) => call(b, 'POST', 'functions/makeItMine', { itemId: item.id, action: 'lock' })));
  const held = res.filter((r) => r.status === 200);
  expect(held.length).toBe(1);
  const holder = BUYERS[res.indexOf(held[0])];
  expect((await s.get('Item', item.id)).make_it_mine_buyer).toBe(`${holder}@example.com`);

  // Everyone tries to finish at once: only the holder's purchase lands
  const fin = await Promise.all(BUYERS.map((b) => call(b, 'POST', 'functions/makeItMine', { itemId: item.id, action: 'confirm', agreeTerms: true })));
  expect(fin.filter((r) => r.status === 200).length).toBe(1);
  expect(fin[BUYERS.indexOf(holder)].status).toBe(200);
  const sold = await s.get('Item', item.id);
  expect(sold.status).toBe('sold');
  expect(sold.sold_to_email).toBe(`${holder}@example.com`);
  // Pressing confirm twice doesn't sell it twice
  expect((await call(holder, 'POST', 'functions/makeItMine', { itemId: item.id, action: 'confirm', agreeTerms: true })).status).toBe(409);
  expect((await s.filter('Invoice', {})).filter((v) => (v.lines || v.items || []).length || true).length).toBeGreaterThan(0);
});

test('a slower writer never undoes a sale', async () => {
  const s = store(env.DB);
  const item = await s.create('Item', { title: 'Clock', seller_email: 'info@collectivehudson.com', status: 'prisometer', prisometer_start_price: 400 }, 'x');
  // A timer read the item, then a sale landed, then the timer tries to write its stale decision
  const stale = s.update('Item', item.id, { status: 'unsold' });
  const sale = s.updateIf('Item', item.id, { status: 'sold', sold_price: 400 }, { where: "json_extract(data, '$.status') = 'prisometer'" });
  const [a, b] = await Promise.allSettled([stale, sale]);
  const end = await s.get('Item', item.id);
  // Whichever landed first, the item is in one clean state: sold stays sold
  if (b.status === 'fulfilled' && b.value) expect(end.status).toBe('sold');
  else expect(end.status).toBe('unsold');
  expect(a.status === 'fulfilled' || a.reason.status === 409).toBe(true);
  // Unrelated fields written at the same moment are both kept
  const it2 = await s.create('Item', { title: 'Lamp', seller_email: 'info@collectivehudson.com', status: 'first_bids' }, 'x');
  await Promise.all([s.update('Item', it2.id, { title: 'Lamp, brass' }), s.updateIf('Item', it2.id, { highest_bid: 50 }, { where: '1=1', inc: { bid_count: 1 } })]);
  const both = await s.get('Item', it2.id);
  expect(both.title).toBe('Lamp, brass');
  expect(both.highest_bid).toBe(50);
  expect(both.bid_count).toBe(1);
});
