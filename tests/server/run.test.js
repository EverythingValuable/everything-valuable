import { makeD1 } from './d1shim.js';
import { handle } from '../../server/router.js';
import { runTimers } from '../../server/timers.js';
import { store } from '../../server/store.js';
import { setCardCharger } from '../../server/fees.js';
import { expect, test } from 'bun:test';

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

// fake LiveAuctioneers
const catalog = { payload: { items: [
  { itemId: 1001, lotNumber: '0001', title: 'Galle Cameo Lamp', lowBidEstimate: 12000, highBidEstimate: 16000, startPrice: 6000, photos: [1,2], imageVersion: 5, isSold: false, salePrice: 0, sellerId: 7519, catalogId: 340063, sellerName: 'Collective Hudson', catalogTitle: '1850 to 1950', saleStartTs: 1726434000, catalogStatus: 'done', lotLocationCity: 'Kingston ', lotLocationRegion: 'NY' },
  { itemId: 1002, lotNumber: '0002', title: 'Sold Vase', lowBidEstimate: 100, highBidEstimate: 200, photos: [1], isSold: true, salePrice: 150, sellerId: 7519, catalogId: 340063, sellerName: 'Collective Hudson' },
  { itemId: 1003, lotNumber: '0003', title: 'Deleted', isDeleted: true, photos: [], sellerId: 7519, catalogId: 340063 },
] } };
const itemHtml = `<html><script>window.__x={"itemDetail":{"byId":{"1001":{"conditionReport":"No issues noted.","description":"\\u003Cb\\u003EKeywords:\\u003C/b\\u003E Art Nouveau, Cameo\\u003Cbr\\u003E\\u003Cb\\u003ESummary:\\u003C/b\\u003E Signed base and shade. A \\"fine\\" lamp.\\u003Cbr\\u003E\\u003Cb\\u003EMeasurement:\\u003C/b\\u003E 25 x 15 in.\\u003Cbr\\u003ECategory: 26725","dimensions":"","itemId":"1001","shippingDimensions":"25 x 15 x 15 in","weight":""}}}}</script></html>`;
globalThis.fetch = async (u) => {
  u = String(u);
  if (u.includes('/content/catalog/340063')) return new Response(JSON.stringify(catalog), { headers: { 'Content-Type': 'application/json' } });
  if (u.includes('/item/1001')) return new Response(itemHtml);
  return new Response('nope', { status: 404 });
};

test('full flow', async () => {
  let r = await call('anon', 'GET', 'setup');
  expect(r.data.needs_setup).toBe(true);
  r = await call('anon', 'POST', 'setup', { ev_password: 'short', gallery_password: 'x' });
  expect(r.status).toBe(400);
  r = await call('anon', 'POST', 'setup', { ev_password: 'ev-password-123', gallery_password: 'ch-password-123' });
  expect(r.data.success).toBe(true);
  r = await call('anon', 'POST', 'setup', { ev_password: 'ev-password-123', gallery_password: 'ch-password-123' });
  expect(r.status).toBe(409);

  r = await call('ch', 'POST', 'auth/login', { email: 'info@collectivehudson.com', password: 'wrong' });
  expect(r.status).toBe(401);
  r = await call('ch', 'POST', 'auth/login', { email: 'INFO@collectivehudson.com', password: 'ch-password-123' });
  expect(r.status).toBe(200); expect(r.data.role).toBe('seller');
  r = await call('ch', 'GET', 'auth/me'); expect(r.data.email).toBe('info@collectivehudson.com');

  // buyer can't import
  r = await call('buyer', 'POST', 'auth/register', { email: 'buyer@x.com', password: 'buyer-pass-1', full_name: 'Bea Buyer' });
  expect(r.status).toBe(200);
  r = await call('buyer', 'POST', 'import/liveauctioneers', { url: 'https://www.liveauctioneers.com/catalog/340063_x/' });
  expect(r.status).toBe(403);

  r = await call('ch', 'POST', 'import/liveauctioneers', { url: 'https://www.liveauctioneers.com/catalog/340063_1850-to-1950/' });
  expect(r.status).toBe(200);
  expect(r.data.catalog.total).toBe(2); expect(r.data.catalog.unsold).toBe(1); expect(r.data.catalog.sold).toBe(1);
  // sold lots never leave the server
  expect(r.data.lots.length).toBe(1); expect(r.data.lots.some(l => l.title === 'Sold Vase')).toBe(false); expect(r.data.catalog.matches_account).toBe(true);
  expect(r.data.lots[0].images[0]).toContain('p1.liveauctioneers.com/7519/340063/1001_1_x.jpg');
  expect(r.data.catalog.house).toBe('Collective Hudson');

  r = await call('ch', 'POST', 'import/liveauctioneers/details', { ids: ['1001'] });
  expect(r.data['1001'].summary).toBe('Signed base and shade. A "fine" lamp.');
  expect(r.data['1001'].dimensions).toBe('25 x 15 in.');
  expect(r.data['1001'].keywords).toBe('Art Nouveau, Cameo');
  expect(r.data['1001'].condition_notes).toBe('No issues noted.');

  // approve: one bad (reserve > start), one good now, one scheduled
  r = await call('ch', 'POST', 'import/approve', { lots: [
    { source: 'liveauctioneers', source_id: '1001', sale_ref: 'liveauctioneers:340063', title: 'Galle Cameo Lamp', category: 'decorative_art', images: ['a'], prisometer_start_price: 11000, reserve_price: 7000, estimated_low: 10000, estimated_high: 15000, opening_bid: 5000, first_bids_duration_hours: 1, phase_2_duration_hours: 1, prisometer_duration_hours: 10 },
    { title: 'Bad', prisometer_start_price: 100, reserve_price: 500 },
    // sold on LiveAuctioneers: never stored, even if the browser sends it
    { source: 'liveauctioneers', source_id: '1002', sale_ref: 'liveauctioneers:340063', title: 'Sold Vase', prisometer_start_price: 300, reserve_price: 200, opening_bid: 100 },
    { title: 'Later', prisometer_start_price: 100, reserve_price: 50, opening_bid: 30, start_at: new Date(Date.now() + 2 * 3600e3).toISOString() },
  ] });
  expect(r.data.live).toBe(1); expect(r.data.scheduled).toBe(1); expect(r.data.skipped.length).toBe(2);
  expect(r.data.skipped.find(x => x.title === 'Sold Vase').reason).toBe('Sold on LiveAuctioneers');
  const lampId = r.data.items[0].id, laterId = r.data.items[1].id;
  // every item gets its own Everything Valuable ID; sellers can't change it, and buyers don't see the LiveAuctioneers lot number
  {
    const st = store(env.DB);
    const a = await st.get('Item', lampId), b = await st.get('Item', laterId);
    expect(a.ev_id).toMatch(/^EV-\d{6}$/); expect(b.ev_id).toMatch(/^EV-\d{6}$/); expect(a.ev_id).not.toBe(b.ev_id);
    await call('ch', 'PATCH', 'entities/Item/' + lampId, { ev_id: 'EV-1' });
    expect((await st.get('Item', lampId)).ev_id).toBe(a.ev_id);
    const seen = await call('anon', 'GET', 'entities/Item/' + lampId);
    expect(seen.data.ev_id).toBe(a.ev_id); expect(seen.data.lot_number).toBeUndefined();
  }
  // re-import same lot is skipped
  r = await call('ch', 'POST', 'import/approve', { lots: [{ source: 'liveauctioneers', source_id: '1001', sale_ref: 'liveauctioneers:340063', title: 'Galle Cameo Lamp', prisometer_start_price: 11000, reserve_price: 7000 }] });
  expect(r.data.skipped[0].reason).toBe('Already listed');

  // reserve hidden from buyer, visible to seller
  r = await call('buyer', 'GET', `entities/Item/${lampId}`);
  expect(r.data.reserve_price).toBeUndefined();
  // buyers never see the floor or how long the PRI$OMETER runs, only how fast it moves
  expect(r.data.prisometer_floor_price).toBeUndefined();
  expect(r.data.prisometer_duration_hours).toBeUndefined();
  expect(r.data.prisometer_drop_per_hour).toBe(470);
  r = await call('ch', 'GET', `entities/Item/${lampId}`);
  expect(r.data.reserve_price).toBe(7000); expect(r.data.prisometer_floor_price).toBe(6300);
  r = await call('anon', 'GET', `entities/Item?q=${encodeURIComponent(JSON.stringify({ status: 'first_bids' }))}`);
  expect(r.data.length).toBe(1); expect(r.data[0].reserve_price).toBeUndefined();

  // buyer cannot write the item or bids directly
  r = await call('buyer', 'PATCH', `entities/Item/${lampId}`, { status: 'sold' });
  expect(r.status).toBe(403);
  r = await call('buyer', 'PATCH', `entities/Item/${lampId}`, { view_count: 1 });
  expect(r.status).toBe(200);
  r = await call('buyer', 'POST', 'entities/Bid', { item_id: lampId, amount: 1 });
  expect(r.status).toBe(403);

  // bids
  r = await call('ch', 'POST', 'functions/placeBid', { itemId: lampId, amount: 9000 });
  expect(r.status).toBe(403); // seller on own item
  r = await call('buyer', 'POST', 'functions/placeBid', { itemId: lampId, amount: 8550 });
  expect(r.status).toBe(400); // not on a $250 step from 5001
  // terms of sale: agreed once per lot before the first bid, recorded on the server only
  r = await call('buyer', 'POST', 'functions/placeBid', { itemId: lampId, amount: 8501 });
  expect(r.status).toBe(428); expect(r.data.needsTerms).toBe(true);
  r = await call('buyer', 'POST', 'entities/TermsAgreement', { item_id: lampId });
  expect(r.status).toBe(403);
  r = await call('buyer', 'POST', 'functions/placeBid', { itemId: lampId, amount: 8501, agreeTerms: true });
  expect(r.status).toBe(200);
  r = await call('buyer', 'POST', 'functions/placeBid', { itemId: lampId, amount: 8751 });
  expect(r.status).toBe(200);
  {
    const st = store(env.DB);
    const [chProf] = await st.filter('SellerProfile', { user_email: 'info@collectivehudson.com' });
    await st.update('SellerProfile', chProf.id, { terms_and_conditions: 'Sold as is.', payment_instructions: 'Wire to account 123' });
    r = await call('buyer', 'POST', 'functions/placeBid', { itemId: lampId, amount: 9001 });
    expect(r.status).toBe(428); // the seller changed the terms, so the buyer is asked again
    r = await call('buyer', 'POST', 'functions/placeBid', { itemId: lampId, amount: 9001, agreeTerms: true });
    expect(r.status).toBe(200);
    const ag = await st.filter('TermsAgreement', { item_id: lampId });
    expect(ag.length).toBe(2); expect(ag.some((x) => x.seller_terms === 'Sold as is.')).toBe(true);
    // buyers see the seller's terms but not their payment details or defaults
    r = await call('buyer', 'GET', 'entities/SellerProfile/' + chProf.id);
    expect(r.data.terms_and_conditions).toBe('Sold as is.'); expect(r.data.payment_instructions).toBeUndefined();
    expect(r.data.default_first_bids_hours).toBeUndefined();
    r = await call('ch', 'GET', 'entities/SellerProfile/' + chProf.id);
    expect(r.data.payment_instructions).toBe('Wire to account 123');
  }
  r = await call('buyer', 'POST', 'functions/placeBid', { itemId: lampId, amount: 8001 });
  expect(r.status).toBe(409);
  r = await call('buyer', 'GET', `entities/Bid?q=${encodeURIComponent(JSON.stringify({ item_id: lampId }))}`);
  expect(r.data[0].bidder_email).toBe('buyer@x.com');
  r = await call('anon', 'GET', `entities/Bid?q=${encodeURIComponent(JSON.stringify({ item_id: lampId }))}`);
  expect(r.data[0].bidder_email).toBe('another-buyer');
  // a description change after bids: recorded, shown to everyone, and the earlier bidder may withdraw
  {
    r = await call('buyer', 'POST', 'functions/retractBid', { itemId: lampId });
    expect(r.status).toBe(409); // nothing changed yet
    r = await call('ch', 'PATCH', `entities/Item/${lampId}`, { title: 'Cameo lamp in the style of Galle' });
    expect(r.status).toBe(200); expect(r.data.description_changed_at).toBeTruthy();
    r = await call('anon', 'GET', `entities/LotUpdate?q=${encodeURIComponent(JSON.stringify({ item_id: lampId }))}`);
    expect(r.data.length).toBe(1); expect(r.data[0].changes[0].after).toBe('Cameo lamp in the style of Galle');
    r = await call('buyer', 'POST', 'entities/LotUpdate', { item_id: lampId, changes: [] });
    expect(r.status).toBe(403);
    r = await call('buyer', 'POST', 'functions/retractBid', { itemId: lampId });
    expect(r.status).toBe(200); expect(r.data.withdrawn).toBe(3); expect(r.data.highest_bid).toBe(0);
    r = await call('buyer', 'GET', `entities/Item/${lampId}`);
    expect(r.data.highest_bid).toBe(0); expect(r.data.bid_count).toBe(0);
    r = await call('buyer', 'POST', 'functions/retractBid', { itemId: lampId });
    expect(r.status).toBe(409); // already withdrawn
    r = await call('buyer', 'POST', 'functions/placeBid', { itemId: lampId, amount: 9001 });
    expect(r.status).toBe(200);
    r = await call('buyer', 'POST', 'functions/retractBid', { itemId: lampId });
    expect(r.status).toBe(409); // a bid after the change can't be withdrawn
  }

  // Make It Mine not in phase 1
  r = await call('buyer', 'POST', 'functions/makeItMine', { itemId: lampId, action: 'lock' });
  expect(r.status).toBe(409);

  // time travel: end phase 1 -> phase 2
  const s = store(env.DB);
  await s.update('Item', lampId, { first_bids_end: new Date(Date.now() - 1000).toISOString() });
  let t = await runTimers(env.DB, { force: true });
  let it = await s.get('Item', lampId);
  expect(it.status).toBe('buy_now');
  // bid above price blocked in phase 2
  r = await call('buyer', 'POST', 'functions/placeBid', { itemId: lampId, amount: 11251 });
  expect(r.status).toBe(409);

  // two buyers race Make It Mine
  await call('b2', 'POST', 'auth/register', { email: 'b2@x.com', password: 'buyer-pass-2' });
  r = await call('buyer', 'POST', 'functions/makeItMine', { itemId: lampId, action: 'lock' });
  expect(r.status).toBe(200); expect(r.data.price).toBe(11000);
  r = await call('b2', 'POST', 'functions/makeItMine', { itemId: lampId, action: 'lock' });
  expect(r.status).toBe(409);
  r = await call('b2', 'POST', 'functions/makeItMine', { itemId: lampId, action: 'confirm' });
  expect(r.status).toBe(409);
  r = await call('buyer', 'POST', 'functions/makeItMine', { itemId: lampId, action: 'confirm' });
  expect(r.status).toBe(428); // Make It Mine asks for the terms every time
  r = await call('buyer', 'POST', 'functions/makeItMine', { itemId: lampId, action: 'confirm', agreeTerms: true });
  expect(r.status).toBe(200); expect(r.data.aboveReserve).toBe(true);
  expect(r.data.serviceFee).toBe(1130); expect(r.data.feeCredit).toBe(565);
  it = await s.get('Item', lampId);
  expect(it.status).toBe('sold'); expect(it.sold_to_email).toBe('buyer@x.com');
  const inv = await s.filter('Invoice', { item_id: lampId });
  expect(inv.length).toBe(1); expect(inv[0].total_amount).toBe(11000 - 565);
  // invoice private
  r = await call('b2', 'GET', `entities/Invoice/${inv[0].id}`); expect(r.status).toBe(404);
  r = await call('buyer', 'GET', `entities/Invoice/${inv[0].id}`); expect(r.status).toBe(404); // drafts are the seller's only
  expect(inv[0].number).toBe('CH-0001'); expect(inv[0].items[0].ev_id).toMatch(/^EV-\d+$/);
  r = await call('ch', 'POST', 'entities/Invoice', { seller_email: 'info@collectivehudson.com', buyer_email: 'buyer@x.com', total_amount: 1 });
  expect(r.status).toBe(403); // invoices are made by sales, not by hand
  // the buyer's fee is recorded once, through the one fee step; nobody can make one from the browser
  let fees = await s.filter('FeeCharge', { item_id: lampId });
  expect(fees.length).toBe(1); expect(fees[0].amount).toBe(1130); expect(fees[0].how).toBe('make_it_mine'); expect(fees[0].buyer_email).toBe('buyer@x.com');
  r = await call('buyer', 'POST', 'entities/FeeCharge', { item_id: lampId, amount: 1, buyer_email: 'buyer@x.com' }); expect(r.status).toBe(403);
  r = await call('buyer', 'GET', 'entities/FeeCharge/' + fees[0].id); expect(r.status).toBe(200);
  r = await call('b2', 'GET', 'entities/FeeCharge/' + fees[0].id); expect(r.status).toBe(404);

  // scheduled opens when its time comes
  await s.update('Item', laterId, { first_bids_start: new Date(Date.now() - 1000).toISOString() });
  await runTimers(env.DB, { force: true });
  expect((await s.get('Item', laterId)).status).toBe('first_bids');

  // Make It Mine ends -> the PRI$OMETER starts with its own hidden length near the seller's 3 days
  r = await call('ch', 'POST', 'import/approve', { lots: [{ title: 'Clock', prisometer_start_price: 600, reserve_price: 500, opening_bid: 200, prisometer_duration_hours: 72 }] });
  const clockId = r.data.items[0].id;
  await s.update('Item', clockId, { status: 'buy_now', phase_2_end: new Date(Date.now() - 1000).toISOString() });
  await runTimers(env.DB, { force: true });
  const clock = await s.get('Item', clockId);
  expect(clock.status).toBe('prisometer');
  expect(clock.prisometer_run_hours).toBeGreaterThanOrEqual(60); expect(clock.prisometer_run_hours).toBeLessThanOrEqual(84);
  r = await call('buyer', 'GET', 'entities/Item/' + clockId);
  expect(r.data.prisometer_run_hours).toBeUndefined();
  expect(r.data.prisometer_drop_per_hour).toBeCloseTo(150 / clock.prisometer_run_hours, 3);

  // phase 3 below reserve -> pending_review, no invoice, offer recorded
  r = await call('ch', 'POST', 'import/approve', { lots: [{ title: 'Bronze', prisometer_start_price: 1000, reserve_price: 800, opening_bid: 500, first_bids_duration_hours: 1, phase_2_duration_hours: 1, prisometer_duration_hours: 1 }] });
  const bId = r.data.items[0].id;
  // the first bid can't go under the seller's opening bid
  r = await call('b2', 'POST', 'functions/placeBid', { itemId: bId, amount: 400 });
  expect(r.status).toBe(400); expect(r.data.error).toContain('$500');
  r = await call('b2', 'POST', 'functions/placeBid', { itemId: bId, amount: 500, agreeTerms: true });
  expect(r.status).toBe(200);
  await s.update('Item', bId, { status: 'prisometer', prisometer_activated_at: new Date(Date.now() - 2 * 3600e3).toISOString() });
  await runTimers(env.DB, { force: true });
  it = await s.get('Item', bId);
  expect(it.status).toBe('pending_review'); expect(it.pending_offer_amount).toBe(500); expect(it.pending_offer_email).toBe('b2@x.com');
  expect((await s.filter('Invoice', { item_id: bId })).length).toBe(0);
  const emails = await s.all('EmailLog'); expect(emails.length).toBeGreaterThan(0);

  // the seller decides the offer on the server: only the seller, and accept makes the sale and its invoice
  r = await call('b2', 'POST', 'functions/decideOffer', { itemId: bId, action: 'accept' });
  expect(r.status).toBe(403);
  r = await call('ch', 'POST', 'functions/decideOffer', { itemId: bId, action: 'accept' });
  expect(r.status).toBe(200);
  it = await s.get('Item', bId);
  expect(it.status).toBe('sold'); expect(it.sold_price).toBe(500); expect(it.sold_to_email).toBe('b2@x.com'); expect(it.sold_via).toBe('seller_accepted');
  const offerInv = (await s.filter('Invoice', { item_id: bId }))[0];
  expect(offerInv.item_price).toBe(500); expect(offerInv.fee_credit).toBe(40); expect(offerInv.total_amount).toBe(460);
  const offerFee = await s.filter('FeeCharge', { item_id: bId });
  expect(offerFee.length).toBe(1); expect(offerFee[0].amount).toBe(80); expect(offerFee[0].how).toBe('accepted_offer');
  expect((await s.all('EmailLog')).some((e) => e.to === 'b2@x.com' && /accepted your offer/.test(e.subject))).toBe(true);
  r = await call('ch', 'POST', 'functions/decideOffer', { itemId: bId, action: 'decline' });
  expect(r.status).toBe(409);
  // sending the invoice works without a PDF and marks it sent; the buyer can't mark it paid
  r = await call('ch', 'POST', 'functions/invoiceAction', { action: 'send', invoiceId: offerInv.id });
  expect(r.status).toBe(200); expect((await s.get('Invoice', offerInv.id)).status).toBe('sent');
  r = await call('b2', 'PATCH', 'entities/Invoice/' + offerInv.id, { status: 'paid' });
  expect(r.status).toBe(403);

  // a whole sale at once: publish to a set end date and time, then delete what isn't bid on
  r = await call('ch', 'POST', 'import/approve', { as_draft: true, lots: [1, 2, 3].map((n) => ({ title: 'Batch ' + n, images: ['https://x/1.jpg'], prisometer_start_price: 300, reserve_price: 200, opening_bid: 100 })) });
  const batch = r.data.items.map((i) => i.id);
  const end = new Date(Date.now() + 21 * 86400e3).toISOString();
  for (const id of batch) await call('ch', 'PATCH', 'entities/Item/' + id, { preview_end_at: end });
  r = await call('ch', 'POST', 'functions/publishItems', { ids: batch });
  expect(r.data.published.length).toBe(3);
  expect((await s.get('Item', batch[0])).first_bids_end).toBe(end);
  r = await call('b2', 'POST', 'functions/deleteItems', { ids: batch });
  expect(r.data.deleted).toBe(0);
  r = await call('ch', 'POST', 'functions/deleteItems', { ids: [...batch, bId] });
  expect(r.data.deleted).toBe(3); expect(r.data.kept[0].reason).toBe('Sold');
  expect(await s.get('Item', batch[1])).toBeNull();

  // a declined card: 48 hours to fix it, the seller holds the invoice; fixed in time, the seller is told to send it
  const mimLot = async (title) => {
    const res = await call('ch', 'POST', 'import/approve', { lots: [{ title, images: ['https://x/1.jpg'], prisometer_start_price: 400, reserve_price: 300, opening_bid: 100 }] });
    const id = res.data.items[0].id;
    await s.update('Item', id, { status: 'buy_now', phase_2_end: new Date(Date.now() + 3600e3).toISOString() });
    await call('buyer', 'POST', 'functions/makeItMine', { itemId: id, action: 'lock' });
    const c = await call('buyer', 'POST', 'functions/makeItMine', { itemId: id, action: 'confirm', agreeTerms: true });
    expect(c.status).toBe(200);
    return id;
  };
  setCardCharger(async () => ({ ok: false, error: 'card_declined' }));
  const vaseId = await mimLot('Declined Vase');
  let vase = await s.get('Item', vaseId);
  expect(vase.status).toBe('sold'); expect(vase.fee_status).toBe('failed');
  expect(new Date(vase.fee_due_by).getTime() - Date.now()).toBeGreaterThan(47.9 * 3600e3);
  let mail = await s.all('EmailLog');
  expect(mail.some((e) => e.to === 'buyer@x.com' && /update your card/.test(e.subject))).toBe(true);
  expect(mail.some((e) => e.to === 'info@collectivehudson.com' && /card declined/.test(e.subject))).toBe(true);
  const invOf = async (id) => (await s.all('Invoice')).find((i) => (i.item_ids || []).includes(id) && i.status !== 'cancelled');
  expect(await invOf(vaseId)).toBeUndefined(); // the item waits off the invoice
  r = await call('ch', 'POST', 'functions/invoiceAction', { action: 'create', itemId: vaseId }); expect(r.status).toBe(409);
  r = await call('anon', 'GET', 'entities/Item/' + vaseId); expect(r.data.fee_status).toBeUndefined();
  setCardCharger(async () => ({ ok: true, id: 'ch_test' }));
  r = await call('buyer', 'POST', 'functions/retryMyFees', {}); expect(r.data.paid).toBe(1);
  vase = await s.get('Item', vaseId); expect(vase.fee_status).toBe('charged');
  expect((await s.filter('FeeCharge', { item_id: vaseId }))[0].status).toBe('charged');
  const vaseInv = await invOf(vaseId);
  expect(vaseInv.items.length).toBe(2); expect(vaseInv.item_ids).toContain(lampId); // paid in time: it joins the unsent invoice
  expect((await s.all('EmailLog')).some((e) => e.to === 'info@collectivehudson.com' && /Fee paid/.test(e.subject))).toBe(true);
  // the seller adds shipping and tax; prices and the credit stay locked; totals are worked out on the server
  r = await call('ch', 'PATCH', 'entities/Invoice/' + vaseInv.id, { items: [] }); expect(r.status).toBe(409);
  r = await call('ch', 'PATCH', 'entities/Invoice/' + vaseInv.id, { total_amount: 1 }); expect(r.status).toBe(409);
  r = await call('ch', 'PATCH', 'entities/Invoice/' + vaseInv.id, { payment_link: 'http://pay.me' }); expect(r.status).toBe(409);
  r = await call('ch', 'PATCH', 'entities/Invoice/' + vaseInv.id, { extras: [{ label: 'Crating', amount: 40 }], tax_rate: 8.125, payment_link: 'https://pay.example.com/ch' });
  expect(r.status).toBe(200);
  {
    const credit = 565 + 35; // lamp $11,000 and vase $400: half of each fee
    const base = 11000 + 400 + 40 - credit;
    expect(r.data.fee_credit).toBe(credit);
    expect(r.data.tax_amount).toBe(Math.round(base * 8.125) / 100);
    expect(r.data.total_amount).toBe(Math.round((base + base * 0.08125) * 100) / 100);
  }
  r = await call('buyer', 'POST', 'functions/invoiceAction', { action: 'send', invoiceId: vaseInv.id }); expect(r.status).toBe(403);
  r = await call('ch', 'POST', 'functions/invoiceAction', { action: 'send', invoiceId: vaseInv.id }); expect(r.status).toBe(200);
  expect(r.data.invoice.seller.name).toBe('Collective Hudson'); expect(r.data.invoice.terms).toBe('Sold as is.');
  expect(r.data.invoice.due_date).toBeTruthy();
  {
    const sentMail = (await s.all('EmailLog')).find((e) => e.to === 'buyer@x.com' && /Invoice CH-0001 from Collective Hudson/.test(e.subject));
    expect(sentMail.from_name).toBe('Collective Hudson'); expect(sentMail.reply_to).toBe('info@collectivehudson.com');
  }
  // the buyer sees it now, says they paid; the seller is told and confirms
  r = await call('buyer', 'GET', 'entities/Invoice/' + vaseInv.id); expect(r.status).toBe(200);
  r = await call('ch', 'POST', 'functions/invoiceAction', { action: 'report_paid', invoiceId: vaseInv.id }); expect(r.status).toBe(404);
  r = await call('buyer', 'POST', 'functions/invoiceAction', { action: 'mark_paid', invoiceId: vaseInv.id }); expect(r.status).toBe(403);
  r = await call('buyer', 'POST', 'functions/invoiceAction', { action: 'report_paid', invoiceId: vaseInv.id }); expect(r.status).toBe(200);
  expect((await s.all('EmailLog')).some((e) => e.to === 'info@collectivehudson.com' && /says they paid invoice CH-0001/.test(e.subject))).toBe(true);
  r = await call('ch', 'POST', 'functions/invoiceAction', { action: 'mark_paid', invoiceId: vaseInv.id }); expect(r.status).toBe(200);
  expect((await s.get('Invoice', vaseInv.id)).status).toBe('paid');
  r = await call('ch', 'PATCH', 'entities/Invoice/' + vaseInv.id, { notes: 'late' }); expect(r.status).toBe(409); // closed once paid

  // not fixed in 48 hours: the sale is cancelled and the lot goes back to the seller, who can relist it
  setCardCharger(async () => ({ ok: false, error: 'card_declined' }));
  const bowlId = await mimLot('Declined Bowl');
  const bowlFee = (await s.filter('FeeCharge', { item_id: bowlId }))[0];
  await s.update('FeeCharge', bowlFee.id, { due_by: new Date(Date.now() - 1000).toISOString() });
  await runTimers(env.DB, { force: true });
  const bowl = await s.get('Item', bowlId);
  expect(bowl.status).toBe('unsold'); expect(bowl.sold_to_email).toBeNull(); expect(bowl.sale_cancelled_reason).toBe('buyer_fee_unpaid');
  expect((await s.get('FeeCharge', bowlFee.id)).status).toBe('void');
  expect((await s.all('Invoice')).some((i) => (i.item_ids || []).includes(bowlId))).toBe(false); // never invoiced
  expect((await s.all('EmailLog')).some((e) => e.to === 'info@collectivehudson.com' && /Sale cancelled/.test(e.subject))).toBe(true);
  r = await call('ch', 'POST', 'functions/publishItems', { ids: [bowlId] });
  expect(r.data.published.length).toBe(1);
  expect((await s.get('Item', bowlId)).sale_cancelled_reason).toBeNull();
  setCardCharger(async () => ({ ok: false, pending: true }));

  // admin functions work for super_admin
  await call('ev', 'POST', 'auth/login', { email: 'info@everythingvaluable.com', password: 'ev-password-123' });
  const users = (await call('ev', 'GET', 'entities/User')).data;
  const b2 = users.find((u) => u.email === 'b2@x.com');
  r = await call('ev', 'POST', 'functions/adminUpdateUser', { target_user_id: b2.id, updates: { account_status: 'suspended' }, reason: 'test' });
  expect(r.status).toBe(200);
  r = await call('b2', 'GET', 'auth/me'); expect(r.status).toBe(401);
  r = await call('buyer', 'GET', 'entities/User'); expect(r.data.length).toBe(1);

  // logout
  r = await call('buyer', 'POST', 'auth/logout'); r = await call('buyer', 'GET', 'auth/me'); expect(r.status).toBe(401);
});
