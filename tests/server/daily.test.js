import { expect, test } from 'bun:test';
import { makeD1 } from './d1shim.js';
import { store, ensureSchema } from '../../server/store.js';
import { dailySummaries } from '../../server/notify.js';

test('the daily summary goes once a day, only to sellers who asked, and only with something to say', async () => {
  const db = makeD1();
  await ensureSchema(db);
  const s = store(db);
  const on = await s.create('SellerProfile', { user_email: 'on@example.com', display_name: 'On Gallery', notify_daily: true });
  await s.create('SellerProfile', { user_email: 'off@example.com', notify_daily: false });
  await s.create('SellerProfile', { user_email: 'quiet@example.com', notify_daily: true });
  const lamp = await s.create('Item', { title: 'Lamp', seller_email: 'on@example.com', status: 'first_bids', first_bids_end: new Date(Date.now() + 40 * 3600000).toISOString() });
  await s.create('Item', { title: 'Vase', seller_email: 'on@example.com', status: 'pending_review' });
  await s.create('Item', { title: 'Chair', seller_email: 'off@example.com', status: 'pending_review' });
  await s.create('Bid', { item_id: lamp.id, bidder_email: 'b@example.com', amount: 100, status: 'active' });
  await s.create('Bid', { item_id: lamp.id, bidder_email: 'c@example.com', amount: 150, status: 'active' });
  await s.create('Message', { item_id: lamp.id, sender_email: 'b@example.com', recipient_email: 'on@example.com', body: 'Is it signed?' });

  // 9am in New York on a winter day is 14:00 UTC; 6am is 11:00 UTC
  const day = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const early = new Date(`${day}T11:00:00Z`).getTime(), morning = new Date(`${day}T14:00:00Z`).getTime();
  await s.update('Item', lamp.id, { first_bids_end: new Date(morning + 6 * 3600000).toISOString() });
  expect(await dailySummaries(db, s, early)).toBe(0);
  expect(await dailySummaries(db, s, morning)).toBe(1);
  expect(await dailySummaries(db, s, morning + 3600000)).toBe(0); // not twice in a day
  const mail = (await s.all('EmailLog')).filter((m) => m.kind === 'daily_summary');
  expect(mail.length).toBe(1);
  expect(mail[0].to).toBe('on@example.com');
  expect(mail[0].body).toContain('1 offer under your reserve is waiting');
  expect(mail[0].body).toContain('1 buyer question is waiting');
  expect(mail[0].body).toContain('2 new bids on 1 item');
  expect(mail[0].body).toContain('1 1stBid$ Preview ends in the next day');
  expect((await s.get('SellerProfile', on.id)).daily_summary_day).toBeTruthy();
  // The next day it goes again
  expect(await dailySummaries(db, s, morning + 24 * 3600000)).toBe(1);
});
