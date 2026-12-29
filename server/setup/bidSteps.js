// One time: sellers still on the first default bid steps get the round ones. Steps a seller set themselves are left alone.
import { DEFAULT_BID_STEPS, isOldDefault } from '../../src/lib/bidSteps.js';

const KEY = 'setup_round_bid_steps';
export async function roundBidSteps(s) {
  if (await s.getMeta(KEY)) return 0;
  let n = 0;
  for (const p of await s.all('SellerProfile')) {
    if (!isOldDefault(p.bid_increment_tiers)) continue;
    await s.update('SellerProfile', p.id, { bid_increment_tiers: DEFAULT_BID_STEPS });
    n++;
  }
  await s.setMeta(KEY, new Date().toISOString());
  return n;
}
