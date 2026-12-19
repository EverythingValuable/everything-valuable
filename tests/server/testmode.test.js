import { expect, test } from 'bun:test';
import { makeD1 } from './d1shim.js';
import { handle } from '../../server/router.js';
import { store } from '../../server/store.js';
import { isTestEmail, pretendCharge } from '../../server/testMode.js';
import { hourMs, previewWindow } from '../../src/lib/timing.js';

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

test('test emails are + variations of the inbox only', () => {
  expect(isTestEmail('me+dealer@icloud.com', 'me@icloud.com')).toBe(true);
  expect(isTestEmail('ME+B1@iCloud.com', 'me@icloud.com')).toBe(true);
  expect(isTestEmail('me@icloud.com', 'me@icloud.com')).toBe(false);
  expect(isTestEmail('me+@icloud.com', 'me@icloud.com')).toBe(false);
  expect(isTestEmail('mex+a@icloud.com', 'me@icloud.com')).toBe(false);
  expect(isTestEmail('me+a@gmail.com', 'me@icloud.com')).toBe(false);
  expect(isTestEmail('me+a@icloud.com', null)).toBe(false);
});

test('pretend cards and the fast clock', () => {
  expect(pretendCharge({ payment_method_label: 'Card ending 4242' }).ok).toBe(true);
  expect(pretendCharge({ payment_method_label: 'Card ending 0002' }).ok).toBe(false);
  expect(pretendCharge(null).ok).toBe(false);
  expect(hourMs({})).toBe(3600000);
  expect(hourMs({ hour_ms: 60000 })).toBe(60000);
  const w = previewWindow({ first_bids_duration_hours: 24, hour_ms: 60000, preview_end_time: '19:00', seller_tz: 'America/New_York' }, 0);
  expect(w.end - w.start).toBe(24 * 60000); // a 1-day test preview lasts 24 minutes
});

test('test accounts end to end: separate lots, fast clock, welcome, password reset, clean-up', async () => {
  await call('anon', 'POST', 'setup', { ev_password: 'ev-password-123', gallery_password: 'ch-password-123' });
  await call('ev', 'POST', 'auth/login', { email: 'info@everythingvaluable.com', password: 'ev-password-123' });
  let r = await call('ev', 'POST', 'admin/test-inbox', { inbox: 'me+x@icloud.com' });
  expect(r.status).toBe(400);
  r = await call('ev', 'POST', 'admin/test-inbox', { inbox: 'Me@iCloud.com' });
  expect(r.data.inbox).toBe('me@icloud.com');
  r = await call('real', 'POST', 'admin/test-inbox', { inbox: 'x@y.com' });
  expect(r.status).toBe(403);

  // sign-ups: test and real, both welcomed
  r = await call('dealer', 'POST', 'auth/register', { email: 'me+dealer@icloud.com', password: 'dealer-pass-1', full_name: 'Test Dealer' });
  expect(r.data.is_test).toBe(true);
  r = await call('real', 'POST', 'auth/register', { email: 'real@x.com', password: 'real-pass-12', full_name: 'Rita Real' });
  expect(r.data.is_test).toBe(false);
  r = await call('tbuyer', 'POST', 'auth/register', { email: 'me+b1@icloud.com', password: 'buyer-pass-1', full_name: 'Test Buyer' });
  const s = store(env.DB);
  const welcomes = (await s.all('EmailLog')).filter((e) => e.kind === 'welcome');
  expect(welcomes.map((e) => e.to).sort()).toEqual(['me+b1@icloud.com', 'me+dealer@icloud.com', 'real@x.com']);
  expect(welcomes.find((e) => e.to === 'real@x.com').body).toContain('Hi Rita,');

  // the test dealer becomes a seller and lists a lot: it runs on the fast clock
  r = await call('dealer', 'POST', 'functions/submitSellerApplication', { full_name: 'Test Dealer', business_name: 'Test Gallery', seller_type: 'dealer', value_range: 'Over $100,000' });
  expect(r.status).toBe(200);
  r = await call('dealer', 'POST', 'functions/submitSellerApplication', { full_name: 'Test Dealer', seller_type: 'dealer' });
  expect(r.status).toBe(400); // one application at a time
  const appId = (await s.filter('SellerApplication', {}))[0].id;
  r = await call('dealer', 'POST', 'functions/adminApproveRejectSeller', { application_id: appId, action: 'approve' });
  expect(r.status).toBe(403);
  r = await call('ev', 'POST', 'functions/adminApproveRejectSeller', { application_id: appId, action: 'approve', admin_notes: '<b>Welcome</b>' });
  expect(r.status).toBe(200);
  expect((await call('dealer', 'GET', 'auth/me')).data.role).toBe('seller');
  const mails = await s.all('EmailLog');
  expect(mails.some((m) => m.to === 'me+dealer@icloud.com' && /Received/.test(m.subject))).toBe(true);
  expect(mails.some((m) => m.to === 'info@everythingvaluable.com' && /New seller application: Test Dealer \(Test Gallery\)/.test(m.subject))).toBe(true);
  const approved = mails.find((m) => m.to === 'me+dealer@icloud.com' && /Approved/.test(m.subject));
  expect(approved.body).toContain('everythingvaluable.com/seller'); expect(approved.body).not.toContain('receive payments');
  r = await call('dealer', 'POST', 'entities/Item', { title: 'Test vase', opening_bid: 100, reserve_price: 200, prisometer_start_price: 400, first_bids_duration_hours: 24, images: ['x'], category: 'decorative_art' });
  const lotId = r.data.id;
  r = await call('dealer', 'POST', 'functions/publishItems', { ids: [lotId] });
  expect(r.data.published).toEqual([lotId]);
  const lot = await s.get('Item', lotId);
  expect(lot.is_test).toBe(true); expect(lot.hour_ms).toBe(60000);
  const mins = (new Date(lot.first_bids_end) - new Date(lot.first_bids_start)) / 60000;
  expect(mins).toBe(24);

  // real people never see test lots or test sellers; test accounts and admins do
  expect((await call('real', 'GET', `entities/Item/${lotId}`)).status).toBe(404);
  expect((await call('real', 'GET', 'entities/Item')).data.some((i) => i.id === lotId)).toBe(false);
  expect((await call('anon', 'GET', 'entities/SellerProfile')).data.some((p) => p.display_name === 'Test Gallery')).toBe(false);
  expect((await call('tbuyer', 'GET', `entities/Item/${lotId}`)).status).toBe(200);
  expect((await call('ev', 'GET', `entities/Item/${lotId}`)).status).toBe(200);

  // a real account can't bid on a test lot, a test account can't bid on a real one
  r = await call('real', 'POST', 'functions/placeBid', { itemId: lotId, amount: 100, agreeTerms: true });
  expect(r.status).toBe(403);
  const realLot = await s.create('Item', { title: 'Real lot', seller_email: 'info@collectivehudson.com', status: 'first_bids', opening_bid: 10, prisometer_start_price: 50, reserve_price: 20 });
  r = await call('tbuyer', 'POST', 'functions/placeBid', { itemId: realLot.id, amount: 10, agreeTerms: true });
  expect(r.status).toBe(403); expect(r.data.error).toContain('Test accounts');
  r = await call('tbuyer', 'POST', 'functions/placeBid', { itemId: lotId, amount: 100, agreeTerms: true });
  expect(r.status).toBe(200);

  // forgot password: the same answer for unknown emails, a one-time link for real ones
  expect((await call('anon', 'POST', 'auth/forgot', { email: 'nobody@x.com' })).data.success).toBe(true);
  await call('anon', 'POST', 'auth/forgot', { email: 'REAL@x.com' });
  const mail = (await s.all('EmailLog')).find((e) => e.kind === 'password_reset');
  const token = mail.body.match(/token=([0-9a-f]{64})/)[1];
  expect((await call('anon', 'POST', 'auth/reset', { token, password: 'short' })).status).toBe(400);
  expect((await call('anon', 'POST', 'auth/reset', { token, password: 'brand-new-pass' })).status).toBe(200);
  expect((await call('anon', 'POST', 'auth/reset', { token, password: 'again-new-pass' })).status).toBe(400); // used once
  expect((await call('real2', 'POST', 'auth/login', { email: 'real@x.com', password: 'real-pass-12' })).status).toBe(401);
  expect((await call('real2', 'POST', 'auth/login', { email: 'real@x.com', password: 'brand-new-pass' })).status).toBe(200);
  expect((await call('real', 'GET', 'auth/me')).status).toBe(401); // the old session was signed out

  // clear test data: test accounts, lots, bids and mail go; real ones stay
  expect((await call('real2', 'POST', 'admin/clear-test')).status).toBe(403);
  r = await call('ev', 'POST', 'admin/clear-test');
  expect(r.data.lots).toBe(1);
  expect(await s.get('Item', lotId)).toBeNull();
  expect((await s.all('Bid')).length).toBe(0);
  expect((await s.all('User')).map((u) => u.email).sort()).toEqual(['info@collectivehudson.com', 'info@everythingvaluable.com', 'real@x.com']);
  expect(await s.get('Item', realLot.id)).toBeTruthy();
  expect((await call('dealer2', 'POST', 'auth/login', { email: 'me+dealer@icloud.com', password: 'dealer-pass-1' })).status).toBe(401);
});
