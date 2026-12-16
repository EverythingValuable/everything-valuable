import { makeD1 } from './d1shim.js';
import { handle } from '../../server/router.js';
import { expect, test } from 'bun:test';
const env = { DB: makeD1() };
let cookie = '';
globalThis.window = { location: { href: '/', pathname: '/', search: '', origin: 'https://ev.test' } };
globalThis.fetch = async (path, opts = {}) => {
  const headers = new Headers(opts.headers || {}); if (cookie) headers.set('Cookie', cookie);
  const res = await handle(new Request('https://ev.test' + path, { ...opts, headers }), env, { waitUntil() {} });
  const sc = res.headers.get('Set-Cookie'); if (sc) cookie = sc.split(';')[0];
  return res;
};
const { base44, ev } = await import('../../src/api/evClient.js');
test('client shape', async () => {
  await ev.request('POST', '/setup', { ev_password: 'ev-password-123', gallery_password: 'ch-password-123' });
  let err; try { await base44.auth.me(); } catch (e) { err = e; }
  expect(err.status).toBe(401);
  await base44.auth.login('info@collectivehudson.com', 'ch-password-123');
  const me = await base44.auth.me(); expect(me.role).toBe('seller');
  const prof = await base44.entities.SellerProfile.filter({ user_email: me.email }).then(r => r[0]);
  expect(prof.display_name).toBe('Collective Hudson');
  const it = await base44.entities.Item.create({ title: 'Test', category: 'other', prisometer_start_price: 100, reserve_price: 50, status: 'first_bids' });
  expect(it.seller_email).toBe(me.email); expect(it.status).toBe('first_bids'); expect(it.bid_count).toBe(0);
  const list = await base44.entities.Item.filter({ status: ['first_bids', 'prisometer'] }, '-created_date', 8);
  expect(list.length).toBe(1);
  const upd = await base44.entities.Item.update(it.id, { title: 'Test 2' }); expect(upd.title).toBe('Test 2');
  const got = await base44.entities.Item.filter({ id: it.id }).then(r => r[0]); expect(got.title).toBe('Test 2');
  let fe; try { await base44.functions.invoke('placeBid', { itemId: it.id, amount: 60 }); } catch (e) { fe = e; }
  expect(fe.response.data.error).toContain('own item');
  const r = await base44.functions.invoke('removeBid', { bidId: 'x', itemId: it.id }).catch(e => e);
  expect(r.response.status).toBe(403);
  const events = [];
  const unsub = base44.entities.Item.subscribe((e) => events.push(e));
  unsub();
  const sent = await base44.integrations.Core.SendEmail({ to: 'a@b.c', subject: 's', body: 'b' });
  expect(sent.logged).toBe(true);
  await base44.entities.Item.update(it.id, { status: 'draft' }); await base44.entities.Item.delete(it.id);
  expect((await base44.entities.Item.list()).length).toBe(0);
});
