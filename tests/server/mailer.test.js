import { expect, test } from 'bun:test';
import { makeD1 } from './d1shim.js';
import { store, ensureSchema } from '../../server/store.js';
import { deliver, setMailTransport, wrap } from '../../server/mailer.js';
import { notifyLotChange } from '../../server/lotChanges.js';

const db = makeD1();
const ready = ensureSchema(db);

function fakeMailer(reply = { ok: true, messageId: 'm-1' }) {
  const sent = [];
  return { sent, fetch: async (url, init) => { sent.push(JSON.parse(init.body)); return Response.json(reply); } };
}

test('plain text becomes a branded email with clickable links; the sender is fixed', async () => {
  await ready; const s = store(db);
  const m = fakeMailer(); setMailTransport(m);
  const r = await deliver(db, { to: 'a@x.com', subject: 'Hi', body: 'Line one <b>\n\nSee https://everythingvaluable.com/item/1.', kind: 'test' });
  expect(r).toEqual({ sent: true, message_id: 'm-1' });
  expect(m.sent[0].from.email).toBe('notifications@mail.everythingvaluable.com');
  expect(m.sent[0].replyTo).toBe('info@everythingvaluable.com');
  expect(m.sent[0].html).toContain('href="https://everythingvaluable.com/item/1"');
  expect(m.sent[0].html).toContain('Line one &lt;b&gt;');
  expect(m.sent[0].text).toContain('Line one <b>');
  const [log] = await s.all('EmailLog');
  expect(log.sent).toBe(true); expect(log.kind).toBe('test');
  setMailTransport(null);
});

test('a failed send is logged, never thrown; no mailer means logged only', async () => {
  await ready; const s = store(db);
  setMailTransport(fakeMailer({ ok: false, code: 'E_RECIPIENT_SUPPRESSED' }));
  expect((await deliver(db, { to: 'b@x.com', subject: 'S', body: 'x' })).error).toBe('E_RECIPIENT_SUPPRESSED');
  setMailTransport({ fetch: async () => { throw new Error('down'); } });
  expect((await deliver(db, { to: 'b@x.com', subject: 'S', body: 'x' })).error).toBe('down');
  setMailTransport(null);
  expect(await deliver(db, { to: 'b@x.com', subject: 'S', body: 'x' })).toEqual({ sent: false, logged: true });
  expect((await s.all('EmailLog')).length).toBe(4); // one from the test before
  expect(wrap('a')).toContain('Everything Valuable');
});

test('a description change emails bidders (with the withdraw deadline) and savers, not the seller', async () => {
  await ready; const s = store(db);
  const m = fakeMailer(); setMailTransport(m);
  const item = await s.create('Item', { title: 'Lamp', seller_email: 'seller@x.com', status: 'first_bids' });
  await s.create('Bid', { item_id: item.id, bidder_email: 'bid@x.com', amount: 10, status: 'active' });
  await s.create('Bid', { item_id: item.id, bidder_email: 'gone@x.com', amount: 5, status: 'retracted' });
  await s.create('WatchlistItem', { item_id: item.id, user_email: 'save@x.com' });
  await s.create('WatchlistItem', { item_id: item.id, user_email: 'seller@x.com' });
  const n = await notifyLotChange(db, s, item, { changes: [{ label: 'Title', before: 'Galle lamp', after: 'Lamp in the style of Galle' }], retract_until: new Date(Date.now() + 48 * 3600000).toISOString() });
  expect(n).toBe(2);
  const byTo = Object.fromEntries(m.sent.map((e) => [e.to[0], e]));
  expect(byTo['bid@x.com'].text).toContain('withdraw your bid until');
  expect(byTo['bid@x.com'].text).toContain('Was: Galle lamp');
  expect(byTo['save@x.com'].text).not.toContain('withdraw');
  setMailTransport(null);
});
