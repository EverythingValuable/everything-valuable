// Admin › Settings › Run the full test: plays every role through the real site, end to end.
//
// It signs up a test dealer and five test buyers (+ variations of the test inbox), and calls the
// same API the website's buttons call, so every real email goes out to the test inbox. Where a stage
// would take minutes, it moves that lot's clock forward and runs the sale clock, as the minutes passing
// would. It returns a report: one line per step, passed or failed, with what it saw.
//
// It starts by clearing earlier test data. Real accounts and lots are never touched.

import { createSession, sessionCookie } from './auth.js';
import { store } from './store.js';
import { runTimers } from './timers.js';
import { testInbox } from './testMode.js';
import { clearTestData } from './testCleanup.js';
import { setMailPace } from './mailer.js';

const PHOTO = '/media/test-lot.jpg'; // a plain picture marked TEST LOT
const randomPassword = () => [...crypto.getRandomValues(new Uint8Array(18))].map((b) => b.toString(36)).join('');

export async function runFullTest(opts) {
  setMailPace(2500); // emails go out about 2.5 seconds apart
  try { return await runSteps(opts); } finally { setMailPace(0); }
}

async function runSteps({ db, env, handle, adminCookie }) {
  const s = store(db);
  const inbox = await testInbox(s);
  if (!inbox) return { ok: false, steps: [{ step: 'Test inbox', ok: false, note: 'Set a test inbox first.' }] };
  const [local, domain] = inbox.split('@');
  const addr = (tag) => `${local}+${tag}@${domain}`;

  const steps = [];
  const cookies = { admin: adminCookie };
  const emailsBefore = new Set((await s.all('EmailLog')).map((e) => e.id));

  // One API call as one of the people
  async function call(who, method, path, body) {
    const headers = { 'Content-Type': 'application/json' };
    if (cookies[who]) headers.Cookie = cookies[who];
    const pending = [];
    const res = await handle(new Request('https://everythingvaluable.com/api/' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env, { waitUntil(p) { pending.push(p); } });
    await Promise.allSettled(pending); // the site's own background work finishes before the next step
    await new Promise((r) => setTimeout(r, 5)); // and every action gets its own moment in time
    const set = res.headers.get('Set-Cookie');
    const pair = set ? set.split(';')[0] : '';
    if (pair && who !== 'admin' && pair.slice(pair.indexOf('=') + 1)) cookies[who] = pair;
    let data = null; try { data = await res.json(); } catch { /* empty */ }
    return { status: res.status, data };
  }
  async function step(name, fn) {
    try {
      const note = await fn();
      steps.push({ step: name, ok: true, note: note || '' });
      return true;
    } catch (e) {
      steps.push({ step: name, ok: false, note: e.message });
      return false;
    }
  }
  const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
  const ok = (r, what) => { expect(r.status >= 200 && r.status < 300, `${what}: ${r.data?.error || 'HTTP ' + r.status}`); return r.data; };
  const lot = (id) => s.get('Item', id);
  // The minutes pass: move a lot's clock and run the sale clock
  const advance = async (id, fields) => { await s.update('Item', id, fields); await runTimers(db, { force: true, setups: false }); return lot(id); };
  const past = () => new Date(Date.now() - 1000).toISOString();

  // ── 0. a clean slate ─────────────────────────────────────────────
  await step('Clear earlier test data', async () => {
    const r = await clearTestData(db, s, inbox);
    return `${r.lots} old test items removed`;
  });

  // ── 1. the dealer signs up, applies and is approved ──────────────
  const dealer = addr('dealer');
  await step('Dealer creates an account (welcome email)', async () => {
    const r = ok(await call('dealer', 'POST', 'auth/register', { email: dealer, password: randomPassword(), full_name: 'Test Dealer' }), 'Sign up');
    expect(r.is_test, 'The account was not marked as a test account');
    return dealer;
  });
  await step('Dealer applies to sell (confirmation to dealer, notice to EV)', async () => {
    ok(await call('dealer', 'POST', 'functions/submitSellerApplication', {
      full_name: 'Test Dealer', business_name: 'Test Gallery', seller_type: 'dealer', phone: '845-555-0100',
      specialty: 'Art glass and silver', value_range: '$1,000–$5,000', message: 'This application was made by the EV full test.',
    }), 'Apply');
  });
  await step('Admin approves the dealer (approval email)', async () => {
    const [app] = await s.filter('SellerApplication', { user_email: dealer });
    expect(app, 'No application found');
    ok(await call('admin', 'POST', 'functions/adminApproveRejectSeller', { application_id: app.id, action: 'approve', admin_notes: 'Approved by the full test.' }), 'Approve');
    const me = ok(await call('dealer', 'GET', 'auth/me'), 'Dealer');
    expect(me.role === 'seller', `Dealer role is ${me.role}, not seller`);
  });
  await step('Dealer fills in account details', async () => {
    const [p] = await s.filter('SellerProfile', { user_email: dealer });
    expect(p, 'No seller profile');
    ok(await call('dealer', 'PATCH', `entities/SellerProfile/${p.id}`, {
      display_name: 'Test Gallery', city: 'Kingston', state: 'NY', country: 'United States', contact_email: dealer,
      pickup_available: true, pickup_details: 'Pickup by appointment, weekdays 10 to 4.', seller_ships: false,
      shipping_info: 'We release items to your shipper.', terms_and_conditions: 'Sold as is. Test terms.',
      payment_instructions: 'Pay by check or wire (test).', default_due_days: 7, invoice_prefix: 'TG',
    }), 'Profile');
  });

  // ── 2. the dealer lists seven lots ─────────────────────────────────
  const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  const ids = {};
  await step('Dealer lists seven items and publishes them', async () => {
    for (const n of names) {
      const r = ok(await call('dealer', 'POST', 'entities/Item', {
        title: `Test item ${n}: Art glass vase`, description: `A test item made by the EV full test (item ${n}).`,
        condition_notes: 'Good, light wear.', dimensions: '10 x 4 in.', category: 'decorative_art', images: [PHOTO],
        opening_bid: 100, reserve_price: 200, prisometer_start_price: 400, below_reserve_percent: 10,
        first_bids_duration_hours: 24, phase_2_duration_hours: 24, prisometer_duration_hours: 24,
      }), `Create item ${n}`);
      ids[n] = r.id;
    }
    const r = ok(await call('dealer', 'POST', 'functions/publishItems', { ids: Object.values(ids) }), 'Publish');
    expect(r.published.length === 7, `Published ${r.published.length} of 7: ${JSON.stringify(r.skipped)}`);
    const a = await lot(ids.A);
    expect(a.is_test && a.hour_ms === 60000, 'Items are not on the fast clock');
    return 'Opening $100, reserve $200, PRI$OMETER $400';
  });
  await step('Test items are hidden from the public', async () => {
    const r = await call('nobody', 'GET', `entities/Item/${ids.A}`);
    expect(r.status === 404, 'A signed-out visitor can see a test item');
  });

  // ── 3. five buyers sign up and add cards ─────────────────────────
  const buyers = { buyer1: '4242', buyer2: '4242', buyer3: '4242', buyer4: '0002', buyer5: '0002' };
  await step('Five buyers create accounts and add cards (welcome emails)', async () => {
    for (const [tag, last4] of Object.entries(buyers)) {
      ok(await call(tag, 'POST', 'auth/register', { email: addr(tag), password: randomPassword(), full_name: `Test ${tag.replace('buyer', 'Buyer ')}` }), `Sign up ${tag}`);
      ok(await call(tag, 'POST', 'entities/BuyerProfile', {
        user_email: addr(tag), full_name: `Test ${tag}`, payment_method_label: `Card ending ${last4}`, payment_method_type: 'card',
        address_line1: '1 Test St', city: 'Kingston', state: 'NY', zip: '12401', country: 'United States',
      }), `Card for ${tag}`);
    }
    return 'Buyers 4 and 5 have cards ending 0002, which always decline';
  });

  // ── 4. lot A: bidding, outbid, a description change, a withdrawal, a win ──
  const bid = (who, id, amount) => call(who, 'POST', 'functions/placeBid', { itemId: id, amount, agreeTerms: true });
  await step('Item A: buyer 1 bids $100, buyer 2 bids $150 (outbid email to buyer 1)', async () => {
    ok(await bid('buyer1', ids.A, 100), 'Buyer 1 bid');
    ok(await bid('buyer2', ids.A, 150), 'Buyer 2 bid');
  });
  await step('Item A: buyer 1 bids $200 (outbid email to buyer 2)', async () => {
    ok(await bid('buyer1', ids.A, 200), 'Buyer 1 bid');
    expect((await lot(ids.A)).highest_bidder_email === addr('buyer1'), 'Buyer 1 is not leading');
  });
  await step('Item A: dealer changes the title (emails to both bidders)', async () => {
    ok(await call('dealer', 'PATCH', `entities/Item/${ids.A}`, { title: 'Test item A: Art glass vase, in the style of Loetz' }), 'Edit');
    const [u] = await s.filter('LotUpdate', { item_id: ids.A });
    expect(u, 'The change was not recorded');
  });
  await step('Item A: buyer 1 withdraws (bid before the change); high bid falls back to buyer 2', async () => {
    const wr = ok(await call('buyer1', 'POST', 'functions/retractBid', { itemId: ids.A }), 'Withdraw');
    const a = await lot(ids.A);
    expect(a.highest_bidder_email === addr("buyer2") && a.highest_bid === 150, `High bid is ${a.highest_bid} by ${a.highest_bidder_email} (withdrew ${wr.withdrawn})`);
  });
  await step('Item A: buyer 2 bids $400 (the PRI$OMETER price) during the preview', async () => {
    ok(await bid('buyer2', ids.A, 400), 'Bid');
  });
  await step('Item A: that late bid keeps the preview open 10 minutes longer', async () => {
    const end = past();
    const a = await advance(ids.A, { first_bids_end: end });
    expect(a.status === 'first_bids' && new Date(a.first_bids_end) - new Date(end) === 10 * 60000, `Item A is ${a.status}, ends ${a.first_bids_end}`);
  });
  await step('Item A: the preview ends and buyer 2 wins (won email, fee charged)', async () => {
    const a = await advance(ids.A, { first_bids_end: new Date().toISOString(), anti_snipe_window_minutes: 1e-9 });
    expect(a.status === 'sold' && a.sold_to_email === addr('buyer2'), `Item A is ${a.status}`);
    const [fee] = await s.filter('FeeCharge', { item_id: ids.A });
    expect(fee?.status === 'charged', `Fee is ${fee?.status}`);
    return `Sold $400, fee $${fee.amount} charged (pretend), $${fee.credit_to_buyer} credited`;
  });

  // ── 5. lot B: Make It Mine, a change of mind, then a purchase ────
  await step('Item B: the preview ends with no bids and Make It Mine opens', async () => {
    const b = await advance(ids.B, { first_bids_end: past() });
    expect(b.status === 'buy_now', `Item B is ${b.status}`);
  });
  await step('Item B: buyer 3 holds the price, then cancels', async () => {
    ok(await call('buyer3', 'POST', 'functions/makeItMine', { itemId: ids.B, action: 'lock' }), 'Hold');
    ok(await call('buyer3', 'POST', 'functions/makeItMine', { itemId: ids.B, action: 'cancel' }), 'Cancel');
    expect(!(await lot(ids.B)).make_it_mine_active, 'The hold was not released');
  });
  await step('Item B: a bid of the $400 asking price is sent to Make It Mine, not taken as a bid', async () => {
    const r = await bid('buyer3', ids.B, 400);
    expect(r.status === 409 && r.data?.useMakeItMine, `The bid returned ${r.status}`);
    expect(!((await lot(ids.B)).highest_bid > 0), 'The bid was recorded');
  });
  await step('Item B: buyer 3 buys it with Make It Mine at $400 (won email)', async () => {
    ok(await call('buyer3', 'POST', 'functions/makeItMine', { itemId: ids.B, action: 'lock' }), 'Hold');
    ok(await call('buyer3', 'POST', 'functions/makeItMine', { itemId: ids.B, action: 'confirm', agreeTerms: true }), 'Confirm');
    const b = await lot(ids.B);
    expect(b.status === 'sold' && b.sold_via === 'make_it_mine', `Item B is ${b.status}`);
  });

  // ── 6. lots C and E: the PRI$OMETER falls to an offer under the reserve ──
  const toPrisometerEnd = async (id) => {
    await advance(id, { first_bids_end: past() });
    await advance(id, { phase_2_end: past() });
    const l = await lot(id);
    expect(l.status === 'prisometer', `Item is ${l.status}, not PRI$OMETER`);
    return advance(id, { prisometer_activated_at: new Date(Date.now() - 400 * 3600000).toISOString() });
  };
  await step('Item C: buyer 1 bids $150; the PRI$OMETER falls to it (offer under the $200 reserve)', async () => {
    ok(await bid('buyer1', ids.C, 150), 'Bid');
    const c = await toPrisometerEnd(ids.C);
    expect(c.status === 'pending_review' && c.pending_offer_amount === 150, `Item C is ${c.status}`);
    return 'Emails: offer under review to buyer 1, review needed to the dealer';
  });
  await step('Item C: the dealer accepts the offer (emails to both)', async () => {
    ok(await call('dealer', 'POST', 'functions/decideOffer', { itemId: ids.C, action: 'accept' }), 'Accept');
    expect((await lot(ids.C)).status === 'sold', 'Item C did not sell');
  });
  await step('Item E: buyer 2 bids $150; the dealer declines the offer (email to buyer 2)', async () => {
    ok(await bid('buyer2', ids.E, 150), 'Bid');
    const e = await toPrisometerEnd(ids.E);
    expect(e.status === 'pending_review', `Item E is ${e.status}`);
    ok(await call('dealer', 'POST', 'functions/decideOffer', { itemId: ids.E, action: 'decline' }), 'Decline');
    expect((await lot(ids.E)).status === 'unsold', 'Item E is not unsold');
  });
  await step('Item G: buyer 1 bids $150; the dealer never answers and the offer ends after 48 hours (emails to both)', async () => {
    ok(await bid('buyer1', ids.G, 150), 'Bid');
    const g = await toPrisometerEnd(ids.G);
    expect(g.status === 'pending_review' && g.pending_offer_due_by, `Item G is ${g.status}`);
    const after = await advance(ids.G, { pending_offer_due_by: past() });
    expect(after.status === 'unsold', `Item G is ${after.status}`);
    expect(!(await s.filter('FeeCharge', { item_id: ids.G })).length, 'Buyer 1 was charged');
  });

  // ── 7. lots D and F: declined cards ──────────────────────────────
  const invoiceWith = async (id) => (await s.all('Invoice')).find((v) => v.status !== 'cancelled' && (v.items || []).some((l) => l.item_id === id));
  const buyNow = async (who, id) => {
    await advance(id, { first_bids_end: past() });
    ok(await call(who, 'POST', 'functions/makeItMine', { itemId: id, action: 'lock' }), 'Hold');
    ok(await call(who, 'POST', 'functions/makeItMine', { itemId: id, action: 'confirm', agreeTerms: true }), 'Confirm');
  };
  await step('Item D: buyer 4 buys with a declined card (card declined emails to buyer 4 and the dealer)', async () => {
    await buyNow('buyer4', ids.D);
    const [fee] = await s.filter('FeeCharge', { item_id: ids.D });
    expect(fee?.status === 'failed', `Fee is ${fee?.status}`);
    expect(!(await invoiceWith(ids.D)), 'Item D is already on an invoice');
  });
  await step('Item D: buyer 4 updates their card in time (fee paid emails to buyer 4 and the dealer)', async () => {
    const [p] = await s.filter('BuyerProfile', { user_email: addr('buyer4') });
    ok(await call('buyer4', 'PATCH', `entities/BuyerProfile/${p.id}`, { payment_method_label: 'Card ending 4242' }), 'New card');
    const r = ok(await call('buyer4', 'POST', 'functions/retryMyFees', {}), 'Retry');
    const [fee] = await s.filter('FeeCharge', { item_id: ids.D });
    expect(fee.status === 'charged', `Fee is ${fee.status} (${JSON.stringify(r)})`);
    expect(await invoiceWith(ids.D), 'Item D did not go on an invoice');
  });
  await step('Item F: buyer 5 buys with a declined card and never fixes it (sale cancelled emails)', async () => {
    await buyNow('buyer5', ids.F);
    const [fee] = await s.filter('FeeCharge', { item_id: ids.F });
    expect(fee?.status === 'failed', `Fee is ${fee?.status}`);
    await s.update('FeeCharge', fee.id, { due_by: past() });
    await runTimers(db, { force: true, setups: false });
    const f = await lot(ids.F);
    expect(f.status !== 'sold', `Item F is still ${f.status}`);
    return `Item F is back with the dealer (${f.status})`;
  });

  // ── 8. invoices: sent, reported paid, marked paid ────────────────
  await step('Dealer sends buyer 2 the invoice for item A (invoice email)', async () => {
    const invs = await s.filter('Invoice', { seller_email: dealer });
    const inv = invs.find((v) => v.buyer_email === addr('buyer2') && v.status === 'draft');
    expect(inv, `No draft invoice for buyer 2 (${invs.length} invoices)`);
    ok(await call('dealer', 'POST', 'functions/invoiceAction', { action: 'send', invoiceId: inv.id }), 'Send');
    steps.invoice = inv.id;
    const sent = await s.get('Invoice', inv.id);
    return `${sent.number}: total $${sent.total_amount}`;
  });
  await step('Buyer 2 says they paid (email to the dealer), dealer marks it paid (email to buyer 2)', async () => {
    const invoiceId = steps.invoice;
    expect(invoiceId, 'No invoice from the step before');
    ok(await call('buyer2', 'POST', 'functions/invoiceAction', { action: 'report_paid', invoiceId }), 'I paid');
    ok(await call('dealer', 'POST', 'functions/invoiceAction', { action: 'mark_paid', invoiceId }), 'Mark paid');
    expect((await s.get('Invoice', invoiceId)).status === 'paid', 'Invoice is not paid');
  });

  // ── 9. a forgotten password ──────────────────────────────────────
  await step('Buyer 1 asks to reset their password (reset email)', async () => {
    ok(await call('nobody', 'POST', 'auth/forgot', { email: addr('buyer1') }), 'Forgot');
  });

  // ── the emails that went out ─────────────────────────────────────
  const emails = (await s.all('EmailLog')).filter((e) => !emailsBefore.has(e.id))
    .sort((a, b) => String(a.created_date).localeCompare(String(b.created_date)))
    .map((e) => ({ to: e.to, subject: e.subject, sent: !!e.sent, error: e.error || null }));
  delete steps.invoice;
  return { ok: steps.every((x) => x.ok), steps, emails, lots: ids };
}
