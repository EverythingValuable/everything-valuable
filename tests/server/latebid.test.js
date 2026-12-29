import { expect, test } from 'bun:test';
import { makeD1 } from './d1shim.js';
import { runTimers } from '../../server/timers.js';
import { store, ensureSchema } from '../../server/store.js';

// A bid at or above the asking price in the last 10 minutes of the preview adds 10 minutes; anything else doesn't.
const env = { DB: makeD1() };
await ensureSchema(env.DB);
const s = store(env.DB);
const MIN = 60000;
const tick = () => runTimers(env.DB, { force: true, setups: false });
async function preview({ amount, bidMinutesBeforeEnd, endedMsAgo = 40000 }) {
  const end = Date.now() - endedMsAgo;
  const item = await s.create('Item', { title: 'Bracelet', status: 'first_bids', opening_bid: 1000, reserve_price: 5000, prisometer_start_price: 8000,
    highest_bid: amount, bid_count: 1, first_bids_end: new Date(end).toISOString() }, 'x');
  const bid = await s.create('Bid', { item_id: item.id, amount, status: 'active', bidder_email: 'a@example.com' }, 'x');
  await env.DB.prepare('UPDATE docs SET created_date = ? WHERE id = ?').bind(new Date(end - bidMinutesBeforeEnd * MIN).toISOString(), bid.id).run();
  return { id: item.id, end };
}

test('at the asking price, 2 minutes before the end: exactly 10 minutes are added to the end time', async () => {
  const { id, end } = await preview({ amount: 8000, bidMinutesBeforeEnd: 2 });
  await tick();
  const item = await s.get('Item', id);
  expect(item.status).toBe('first_bids');
  expect(new Date(item.first_bids_end).getTime()).toBe(end + 10 * MIN);
});

test('at the asking price, 9.8 minutes before the end, still counts when the clock runs late', async () => {
  const { id } = await preview({ amount: 8000, bidMinutesBeforeEnd: 9.8 });
  await tick();
  expect((await s.get('Item', id)).status).toBe('first_bids');
});

test('at the asking price, 11 minutes before the end: no added time, the bidder wins', async () => {
  const { id } = await preview({ amount: 8000, bidMinutesBeforeEnd: 11 });
  await tick();
  const item = await s.get('Item', id);
  expect(item.status).toBe('sold');
  expect(item.sold_price).toBe(8000);
});

test('below the asking price in the last minutes: no added time, the bid carries into Make It Mine', async () => {
  const { id } = await preview({ amount: 7000, bidMinutesBeforeEnd: 1 });
  await tick();
  const item = await s.get('Item', id);
  expect(item.status).toBe('buy_now');
  expect(item.highest_bid).toBe(7000);
});

test('a clock an hour late still gives others 10 minutes to answer', async () => {
  const { id } = await preview({ amount: 8000, bidMinutesBeforeEnd: 2, endedMsAgo: 60 * MIN });
  await tick();
  expect(new Date((await s.get('Item', id)).first_bids_end).getTime()).toBeGreaterThan(Date.now() + 9 * MIN);
});
