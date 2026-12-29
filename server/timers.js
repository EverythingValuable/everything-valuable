// The sale clock. Base44 ran these every 5 minutes on a schedule; here they run alongside normal
// site traffic at most once a minute, so phases change on time without a separate scheduler.

import { store } from './store.js';
import { dailySummaries, firePriceAlerts, previewReminders } from './notify.js';
import { hourMs } from '../src/lib/timing.js';
import activatePrisometer from './fns/activatePrisometer.js';
import checkPrisometerConvergence from './fns/checkPrisometerConvergence.js';
import { createClientFromRequest } from './shim.js';
import { expireFees } from './fees.js';
import { expireOffers } from './offers.js';
import { applyCollectiveHudsonSetup } from './setup/collectiveHudson.js';
import { roundBidSteps } from './setup/bidSteps.js';

const EVERY_MS = 60000;

function serviceRequest(db) {
  const req = new Request('https://internal/timer', { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json' } });
  req.__ev = { db, user: null };
  return req;
}

export async function runTimers(db, { force = false, setups = !force, every = EVERY_MS } = {}) {
  const s = store(db);
  const last = Number(await s.getMeta('last_tick')) || 0;
  if (!force && Date.now() - last < every) return { skipped: true };
  await s.setMeta('last_tick', Date.now());
  // One-time profile setups (see server/setup/)
  if (setups) await applyCollectiveHudsonSetup(s).catch((e) => console.error('setup', e));
  if (setups) await roundBidSteps(s).catch((e) => console.error('bid steps', e));

  // Scheduled listings whose start time has come open their 1stBid$ preview
  let opened = 0;
  for (const item of await s.filter('Item', { status: 'scheduled' })) {
    const startMs = item.first_bids_start ? new Date(item.first_bids_start).getTime() : 0;
    if (!startMs || startMs > Date.now()) continue;
    const hours = item.first_bids_duration_hours || 72;
    await s.update('Item', item.id, {
      status: 'first_bids',
      first_bids_end: item.first_bids_end && new Date(item.first_bids_end).getTime() > startMs
        ? item.first_bids_end
        : new Date(startMs + hours * hourMs(item)).toISOString(),
      current_price: item.prisometer_start_price,
    });
    opened++;
  }

  const a = await (await activatePrisometer(serviceRequest(db))).json();
  const c = await (await checkPrisometerConvergence(serviceRequest(db))).json();
  // Declined fees past their 48 hours: the sale is cancelled and the lot goes back to the seller
  const feesCancelled = await expireFees(createClientFromRequest(serviceRequest(db)));
  // Offers under the reserve the seller hasn't answered in 48 hours end
  const offersEnded = await expireOffers(createClientFromRequest(serviceRequest(db)));
  const alerts = await firePriceAlerts(db, s).catch((e) => { console.error('price alerts', e); return 0; });
  const reminders = await previewReminders(db, s).catch((e) => { console.error('reminders', e); return 0; });
  const summaries = await dailySummaries(db, s).catch((e) => { console.error('daily summary', e); return 0; });
  return { opened, activate: a, converge: c, feesCancelled, offersEnded, alerts, reminders, summaries };
}
