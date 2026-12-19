import { expect, test } from 'bun:test';
import { makeD1 } from './d1shim.js';
import { store, ensureSchema } from '../../server/store.js';
import { changedFields, recordLotChange, retractable, stagePush } from '../../server/lotChanges.js';

const H = 3600000;
const now = Date.parse('2026-12-19T12:00:00Z');
const lot = (o) => ({ id: 'L1', seller_email: 's@x', status: 'first_bids', bid_count: 1, highest_bid: 500, title: 'Oil on canvas, Pablo Picasso', description: 'A fine work.', first_bids_end: new Date(now + 72 * H).toISOString(), ...o });

test('only real wording changes count', () => {
  expect(changedFields(lot({}), { title: 'Oil on canvas,  Pablo Picasso ' })).toEqual([]);
  const c = changedFields(lot({}), { title: 'Oil on canvas, in the style of Pablo Picasso', images: ['x'] });
  expect(c.map((x) => x.field)).toEqual(['title']);
  expect(c[0].before).toBe('Oil on canvas, Pablo Picasso');
});

test('a late change keeps 24 hours on the clock, an early one changes nothing', () => {
  expect(stagePush(lot({}), now)).toEqual({});
  const late = lot({ first_bids_end: new Date(now + 3 * H).toISOString() });
  expect(stagePush(late, now)).toEqual({ first_bids_end: new Date(now + 24 * H).toISOString() });
  expect(stagePush(lot({ status: 'prisometer' }), now)).toEqual({});
});

test('changes are recorded only on live lots with bids, and close edits merge', async () => {
  const db = makeD1(); await ensureSchema(db); const s = store(db);
  expect(await recordLotChange(s, lot({ bid_count: 0, highest_bid: 0 }), { title: 'New' }, now)).toEqual({});
  expect(await recordLotChange(s, lot({ status: 'draft' }), { title: 'New' }, now)).toEqual({});
  const extra = await recordLotChange(s, lot({}), { title: 'In the style of Picasso' }, now);
  expect(extra.description_changed_at).toBe(new Date(now).toISOString());
  await recordLotChange(s, lot({ title: 'In the style of Picasso' }), { title: 'After Picasso', description: 'A print.' }, now + 5 * 60000);
  const ups = await s.filter('LotUpdate', { item_id: 'L1' });
  expect(ups.length).toBe(1);
  expect(ups[0].changes.find((c) => c.field === 'title')).toMatchObject({ before: 'Oil on canvas, Pablo Picasso', after: 'After Picasso' });
  expect(ups[0].changes.length).toBe(2);
  await recordLotChange(s, lot({ title: 'After Picasso' }), { title: 'After Pablo Picasso' }, now + 2 * H);
  expect((await s.filter('LotUpdate', { item_id: 'L1' })).length).toBe(2);
});

test('only bids placed before an open change can be withdrawn', () => {
  const ups = [{ changed_at: new Date(now).toISOString(), retract_until: new Date(now + 48 * H).toISOString() }];
  const bids = [
    { id: 'a', bidder_email: 'b@x', status: 'outbid', created_date: new Date(now - H).toISOString() },
    { id: 'b', bidder_email: 'b@x', status: 'active', created_date: new Date(now + H).toISOString() },
    { id: 'c', bidder_email: 'c@x', status: 'active', created_date: new Date(now - H).toISOString() },
  ];
  expect(retractable(ups, bids, 'b@x', now + 2 * H).map((b) => b.id)).toEqual(['a']);
  expect(retractable(ups, bids, 'b@x', now + 49 * H)).toEqual([]);
});
