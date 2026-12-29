import { expect, test } from 'bun:test';
import { makeD1 } from './d1shim.js';
import { handle } from '../../server/router.js';
import { runTimers } from '../../server/timers.js';
import { setCardCharger } from '../../server/fees.js';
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
const CH = 'info@collectivehudson.com';
const H = 3600000;
const s = store(env.DB);
const tick = () => runTimers(env.DB, { force: true, setups: false });
const item = (o) => s.create('Item', { title: 'Bracelet', seller_email: CH, opening_bid: 1000, reserve_price: 5000, prisometer_start_price: 8000, current_price: 8000,
  phase_2_end: new Date(Date.now() + 24 * H).toISOString(), ...o }, 'x');
const mail = async (to, re) => (await s.all('EmailLog')).some((e) => e.to === to && re.test(e.subject));
const invoicesWith = async (id) => (await s.all('Invoice')).filter((v) => v.status !== 'cancelled' && (v.items || []).some((l) => l.item_id === id));
const buy = async (who, id) => {
  await call(who, 'POST', 'functions/makeItMine', { itemId: id, action: 'lock' });
  return call(who, 'POST', 'functions/makeItMine', { itemId: id, action: 'confirm', agreeTerms: true });
};

test('set up', async () => {
  await call('anon', 'POST', 'setup', { ev_password: 'ev-password-123', gallery_password: 'ch-password-123' });
  await call('ch', 'POST', 'auth/login', { email: CH, password: 'ch-password-123' });
  for (const b of ['a', 'b']) await call(b, 'POST', 'auth/register', { email: `${b}@example.com`, password: 'buyer-password-1', full_name: b });
  const [p] = await s.filter('SellerProfile', { user_email: CH });
  await s.update('SellerProfile', p.id, { bid_increment_tiers: [{ min: 0, max: 999999999, increment: 500 }] });
  setCardCharger(async () => ({ ok: true, id: 'ch' }));
});

test('a bid of the asking price during Make It Mine is Make It Mine; in the preview it is a normal bid', async () => {
  const live = await item({ status: 'buy_now' });
  let r = await call('a', 'POST', 'functions/placeBid', { itemId: live.id, amount: 8000, agreeTerms: true });
  expect(r.status).toBe(409); expect(r.data.useMakeItMine).toBe(true);
  expect((await s.filter('Bid', { item_id: live.id })).length).toBe(0);
  r = await call('a', 'POST', 'functions/placeBid', { itemId: live.id, amount: 7000, agreeTerms: true }); expect(r.status).toBe(200);
  const preview = await item({ status: 'first_bids', first_bids_end: new Date(Date.now() + H).toISOString() });
  r = await call('a', 'POST', 'functions/placeBid', { itemId: preview.id, amount: 8000, agreeTerms: true }); expect(r.status).toBe(200);
});

const offer = async () => {
  const i = await item({ status: 'prisometer', highest_bid: 4600, highest_bidder_email: 'a@example.com', bid_count: 1, prisometer_duration_hours: 24, prisometer_activated_at: new Date(Date.now() - 100 * H).toISOString() });
  await tick();
  return s.get('Item', i.id);
};

test('an offer under the reserve waits 48 hours, then ends: unsold, nobody charged, both told', async () => {
  const o = await offer();
  expect(o.status).toBe('pending_review');
  const left = new Date(o.pending_offer_due_by).getTime() - Date.now();
  expect(left).toBeGreaterThan(47.9 * H); expect(left).toBeLessThanOrEqual(48 * H);
  // the buyer sees their own offer and its deadline; nobody else does
  let r = await call('a', 'GET', `entities/Item/${o.id}`); expect(r.data.pending_offer_amount).toBe(4600); expect(r.data.pending_offer_due_by).toBe(o.pending_offer_due_by);
  r = await call('b', 'GET', `entities/Item/${o.id}`); expect(r.data.pending_offer_amount).toBeUndefined(); expect(r.data.pending_offer_due_by).toBeUndefined();
  // the seller can't push the deadline out from the browser
  await call('ch', 'PATCH', `entities/Item/${o.id}`, { pending_offer_due_by: '2030-01-01T00:00:00Z' });
  expect((await s.get('Item', o.id)).pending_offer_due_by).toBe(o.pending_offer_due_by);
  await tick(); expect((await s.get('Item', o.id)).status).toBe('pending_review');

  await s.update('Item', o.id, { pending_offer_due_by: new Date(Date.now() - 1000).toISOString() });
  r = await call('ch', 'POST', 'functions/decideOffer', { itemId: o.id, action: 'accept' }); expect(r.status).toBe(409);
  await tick();
  const after = await s.get('Item', o.id);
  expect(after.status).toBe('unsold'); expect(after.pending_offer_amount ?? null).toBeNull(); expect(after.offer_expired_at).toBeTruthy();
  expect((await s.filter('FeeCharge', { item_id: o.id })).length).toBe(0);
  expect(await mail('a@example.com', /has ended/)).toBe(true); expect(await mail(CH, /Offer ended/)).toBe(true);
});

test('two answers at once: one counts, one charge', async () => {
  const o = await offer();
  const rs = await Promise.all(['accept', 'accept', 'decline'].map((action) => call('ch', 'POST', 'functions/decideOffer', { itemId: o.id, action })));
  expect(rs.filter((r) => r.status === 200).length).toBe(1);
  expect((await s.filter('FeeCharge', { item_id: o.id })).length).toBeLessThanOrEqual(1);
});

test('an offer from before the rule gets 48 hours from now', async () => {
  const i = await item({ status: 'pending_review', pending_offer_amount: 4600, pending_offer_email: 'a@example.com' });
  await tick();
  const o = await s.get('Item', i.id);
  expect(o.status).toBe('pending_review'); expect(new Date(o.pending_offer_due_by).getTime() - Date.now()).toBeGreaterThan(47.9 * H);
});

test('one declined fee: the paid items are invoiced, and the late one goes on a new invoice once paid', async () => {
  const one = await item({ status: 'buy_now', title: 'One' }), two = await item({ status: 'buy_now', title: 'Two' });
  expect((await buy('b', one.id)).status).toBe(200);
  setCardCharger(async () => ({ ok: false, error: 'declined' }));
  expect((await buy('b', two.id)).status).toBe(200);
  expect((await invoicesWith(two.id)).length).toBe(0);
  let r = await call('b', 'GET', `entities/Item/${two.id}`); expect(r.data.fee_status).toBe('failed'); expect(r.data.fee_due_by).toBeTruthy();
  r = await call('a', 'GET', `entities/Item/${two.id}`); expect(r.data.fee_status).toBeUndefined();
  await call('ch', 'PATCH', `entities/Item/${two.id}`, { fee_status: 'charged' });
  expect((await s.get('Item', two.id)).fee_status).toBe('failed');

  const [first] = await invoicesWith(one.id);
  r = await call('ch', 'POST', 'functions/invoiceAction', { action: 'send', invoiceId: first.id }); expect(r.status).toBe(200);
  expect(r.data.invoice.items.length).toBe(1);
  setCardCharger(async () => ({ ok: true, id: 'ch2' }));
  r = await call('b', 'POST', 'functions/retryMyFees', {}); expect(r.data.paid).toBe(1);
  const [second] = await invoicesWith(two.id);
  expect(second.id).not.toBe(first.id); expect(second.status).toBe('draft'); expect(second.buyer_name).toBe('b');
});

test('an older draft that still lists a declined item is sent without it', async () => {
  const good = await item({ status: 'sold', title: 'Good', sold_price: 1000, sold_to_email: 'a@example.com', fee_status: 'charged' });
  const bad = await item({ status: 'sold', title: 'Bad', sold_price: 500, sold_to_email: 'a@example.com', fee_status: 'failed' });
  const lines = [good, bad].map((i) => ({ item_id: i.id, title: i.title, price: i.sold_price, fee_credit: (i.sold_price * 0.1 + 30) / 2 }));
  const inv = await s.create('Invoice', { number: 'X-1', status: 'draft', seller_email: CH, buyer_email: 'a@example.com', items: lines, item_ids: lines.map((l) => l.item_id), due_days: 7 });
  const r = await call('ch', 'POST', 'functions/invoiceAction', { action: 'send', invoiceId: inv.id });
  expect(r.status).toBe(200); expect(r.data.invoice.items.map((l) => l.title)).toEqual(['Good']); expect(r.data.invoice.total_amount).toBe(935);
  const only = await s.create('Invoice', { number: 'X-2', status: 'draft', seller_email: CH, buyer_email: 'a@example.com', items: [lines[1]], item_ids: [bad.id] });
  expect((await call('ch', 'POST', 'functions/invoiceAction', { action: 'send', invoiceId: only.id })).status).toBe(409);
});
