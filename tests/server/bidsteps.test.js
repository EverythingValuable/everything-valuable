import { expect, test } from 'bun:test';
import { makeD1 } from './d1shim.js';
import { ensureSchema, store } from '../../server/store.js';
import { DEFAULTS } from '../../server/schemas.js';
import { roundBidSteps } from '../../server/setup/bidSteps.js';
import { DEFAULT_BID_STEPS } from '../../src/lib/bidSteps.js';

const OLD = [{ min: 0, max: 1000, increment: 50 }, { min: 1001, max: 5000, increment: 100 }, { min: 5001, max: 999999999, increment: 250 }];

test('new sellers start with round bid steps, the same ones everywhere', async () => {
  expect(DEFAULTS.SellerProfile.bid_increment_tiers).toEqual(DEFAULT_BID_STEPS);
  // every whole amount falls in a step, and round amounts are allowed
  for (const amount of [50, 950, 1000, 1100, 4900, 5000, 7000, 8000, 9500]) {
    const t = DEFAULT_BID_STEPS.find((x) => amount >= x.min && amount <= x.max);
    expect((amount - t.min) % t.increment).toBe(0);
  }
});

test('sellers on the old default are moved once; steps a seller set are kept', async () => {
  const db = makeD1(); await ensureSchema(db); const s = store(db);
  const old = await s.create('SellerProfile', { user_email: 'a@x', bid_increment_tiers: OLD });
  const own = await s.create('SellerProfile', { user_email: 'b@x', bid_increment_tiers: [{ min: 0, max: 999999999, increment: 10 }] });
  expect(await roundBidSteps(s)).toBe(1);
  expect((await s.get('SellerProfile', old.id)).bid_increment_tiers).toEqual(DEFAULT_BID_STEPS);
  expect((await s.get('SellerProfile', own.id)).bid_increment_tiers[0].increment).toBe(10);
  expect(await roundBidSteps(s)).toBe(0);
});
