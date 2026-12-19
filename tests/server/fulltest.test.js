import { expect, test } from 'bun:test';
import { makeD1 } from './d1shim.js';
import { handle } from '../../server/router.js';

const env = { DB: makeD1() };
let cookie = '';
async function call(method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const res = await handle(new Request('https://ev.test/api/' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env, { waitUntil() {} });
  const sc = res.headers.get('Set-Cookie'); if (sc) cookie = sc.split(';')[0];
  return { status: res.status, data: await res.json().catch(() => null) };
}

test('the full test passes every step and sends the emails', async () => {
  await call('POST', 'setup', { ev_password: 'ev-password-123', gallery_password: 'ch-password-123' });
  await call('POST', 'auth/login', { email: 'info@everythingvaluable.com', password: 'ev-password-123' });
  await call('POST', 'admin/test-inbox', { inbox: 'me@icloud.com' });
  const r = await call('POST', 'admin/full-test');
  const failed = r.data.steps.filter((x) => !x.ok);
  if (failed.length) console.log(JSON.stringify(failed, null, 1));
  expect(failed).toEqual([]);
  console.log(r.data.steps.map((x) => `${x.ok ? 'ok ' : 'XX '} ${x.step} ${x.note}`).join('\n'));
  console.log(r.data.emails.length + ' emails\n' + r.data.emails.map((e) => `${e.to} | ${e.subject}`).join('\n'));
  // one "you won" email per sale, and the dealer hears about the Make It Mine sale
  const subj = r.data.emails.map((e) => `${e.to} | ${e.subject}`);
  expect(subj.filter((x) => /Test item A/.test(x) && /won/i.test(x)).length).toBe(1);
  expect(subj.filter((x) => /buyer1.*Test item C/.test(x) && /(won|accepted)/i.test(x)).length).toBe(1);
  expect(subj.some((x) => /dealer.*Sold with Make It Mine: "Test item B/.test(x))).toBe(true);
  // run it twice: it clears its own earlier data first
  const again = await call('POST', 'admin/full-test');
  expect(again.data.steps.filter((x) => !x.ok)).toEqual([]);
}, 60000);
