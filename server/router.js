// All /api routes for the Cloudflare version of Everything Valuable.

import { ensureSchema, store } from './store.js';
import { currentUser, checkPassword, setPassword, createSession, destroySession, sessionCookie, normEmail, isAdmin, isSeller } from './auth.js';
import { canRead, canCreate, canWrite, canDelete, sanitize, stampOwnership, placeOf, cleanItemWrite } from './permissions.js';
import { FUNCTIONS } from './fns/index.js';
import { fetchCatalog, fetchDetails, approveLots, refreshImported, applyReserves, listSales } from './importer.js';
import { runTimers } from './timers.js';
import { classifyLots, fetchFacets } from './classify.js';
import { readScreenshot } from './screenshot.js';
import { priceLockError, statusChangeError, timingChangeError } from './pricing.js';
import { recordLotChange, notifyLotChange } from './lotChanges.js';
import { deliver, setMailTransport, SITE } from './mailer.js';
import { forgetTestInbox, isTestEmail, testInbox } from './testMode.js';
import { requestPasswordReset, resetPassword } from './passwordReset.js';
import { clearTestData } from './testCleanup.js';
import { runFullTest } from './testRun.js';
import { ticketCreated, ticketUpdate } from './support.js';
import { takeDown } from './adminOps.js';
import { messageProblem, messageCreated } from './notify.js';
import { invoicePatchError, invoiceTotals } from './invoices.js';
import * as classifier from './classify.js';

const SITE_URL = 'https://everythingvaluable.com';
const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });
const fail = (status, error) => json({ error }, status);

const DEFAULT_TIERS = [
  { min: 0, max: 1000, increment: 50 },
  { min: 1001, max: 5000, increment: 100 },
  { min: 5001, max: 999999999, increment: 250 },
];

async function readJson(request) {
  try { return await request.json(); } catch { return {}; }
}

export async function handle(request, env, ctx) {
  const db = env.DB;
  if (!db) return fail(500, 'The database is not connected. In Cloudflare, bind a D1 database to this project with the name DB.');
  await ensureSchema(db);
  setMailTransport(env.MAILER);

  const url = new URL(request.url);
  let parts = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const method = request.method.toUpperCase();
  const s = store(db);
  const signedIn = await currentUser(db, request);
  // Test accounts (server/testMode.js): flagged on the user, and only they and admins see test lots
  const inbox = await testInbox(s);
  const user = signedIn ? { ...signedIn, is_test: isTestEmail(signedIn.email, inbox) } : null;
  const seesTest = isAdmin(user) || !!user?.is_test;
  const hiddenTest = (entity, d) => !seesTest && (
    (entity === 'Item' && (d.is_test || isTestEmail(d.seller_email, inbox)))
    || (entity === 'SellerProfile' && isTestEmail(d.user_email, inbox)));

  // Sale timers run alongside normal traffic, at most once a minute
  // The clock Worker (workers/ev-clock.js) calls /api/tick once a minute so the sale clock keeps time when nobody is
  // browsing. It runs the same once-a-minute clock a page visit does, and says nothing about what it did.
  if (parts[0] === 'tick') {
    // The Worker arrives once a minute, give or take a second, so its gap is half a minute: it never skips a beat
    const r = await runTimers(db, { every: 30000 }).catch((e) => { console.error('timers', e); return { error: true }; });
    return json({ ok: !r.error, ran: !r.skipped && !r.error });
  }
  if (ctx?.waitUntil) ctx.waitUntil(runTimers(db).catch((e) => console.error('timers', e)));

  try {
    // ── first-run setup ────────────────────────────────────────────
    if (parts[0] === 'setup') {
      const users = await s.all('User');
      if (method === 'GET') return json({ needs_setup: users.length === 0 });
      if (users.length) return fail(409, 'Setup is already done.');
      const { ev_password, gallery_password } = await readJson(request);
      if (!ev_password || ev_password.length < 10 || !gallery_password || gallery_password.length < 10) {
        return fail(400, 'Choose passwords of at least 10 characters for both accounts.');
      }
      await s.create('User', { email: 'info@everythingvaluable.com', full_name: 'Everything Valuable', role: 'super_admin', account_status: 'active' }, 'setup');
      await setPassword(db, 'info@everythingvaluable.com', ev_password);
      await s.create('User', { email: 'info@collectivehudson.com', full_name: 'Collective Hudson', role: 'seller', seller_status: 'approved', account_status: 'active', approved_at: new Date().toISOString(), approved_by: 'info@everythingvaluable.com' }, 'setup');
      await setPassword(db, 'info@collectivehudson.com', gallery_password);
      await s.create('SellerProfile', {
        user_email: 'info@collectivehudson.com', display_name: 'Collective Hudson', seller_type: 'auction_house',
        city: 'Kingston', state: 'NY', country: 'United States', location: 'Kingston, New York',
        website: 'https://collectivehudson.com', verified: true, onboarding_complete: true,
        default_first_bids_hours: 72, default_prisometer_hours: 72, default_below_reserve_percent: 10,
        bid_increment_tiers: DEFAULT_TIERS,
      }, 'setup');
      return json({ success: true });
    }

    // ── accounts ───────────────────────────────────────────────────
    if (parts[0] === 'auth') {
      const action = parts[1];
      if (action === 'me') {
        if (method === 'GET') return user ? json(user) : fail(401, 'Not signed in');
        if (method === 'PATCH' || method === 'PUT') {
          if (!user) return fail(401, 'Not signed in');
          const body = await readJson(request);
          const allowed = {};
          for (const k of ['full_name', 'phone', 'avatar_url']) if (k in body) allowed[k] = body[k];
          return json(await s.update('User', user.id, allowed));
        }
      }
      if (action === 'login' && method === 'POST') {
        const { email, password } = await readJson(request);
        const [u] = await s.filter('User', { email: normEmail(email) });
        if (!u || !(await checkPassword(db, email, password || ''))) return fail(401, 'That email and password don’t match.');
        if (['suspended', 'locked', 'deleted'].includes(u.account_status)) return fail(403, 'This account is not active.');
        const { token, expires } = await createSession(db, u.email);
        return json({ ...u, is_test: isTestEmail(u.email, inbox) }, 200, { 'Set-Cookie': sessionCookie(token, expires) });
      }
      // Forgot password: always the same answer, so nobody can find out which emails have accounts
      if (action === 'forgot' && method === 'POST') {
        const { email } = await readJson(request);
        await requestPasswordReset(db, s, normEmail(email)).catch((e) => console.error('reset', e));
        return json({ success: true });
      }
      if (action === 'reset' && method === 'POST') {
        const { token, password } = await readJson(request);
        const r = await resetPassword(db, s, token, password);
        if (r.error) return fail(400, r.error);
        const { token: session, expires } = await createSession(db, r.email);
        return json({ success: true }, 200, { 'Set-Cookie': sessionCookie(session, expires) });
      }
      if (action === 'register' && method === 'POST') {
        const { email, password, full_name } = await readJson(request);
        const e = normEmail(email);
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return fail(400, 'Enter a valid email address.');
        if (!password || password.length < 8) return fail(400, 'Use a password of at least 8 characters.');
        const [exists] = await s.filter('User', { email: e });
        if (exists) return fail(409, 'An account with that email already exists. Sign in instead.');
        const u = await s.create('User', { email: e, full_name: String(full_name || '').slice(0, 120), role: 'buyer', account_status: 'active' }, e);
        await setPassword(db, e, password);
        const { token, expires } = await createSession(db, e);
        const first = String(full_name || '').trim().split(/\s+/)[0];
        await deliver(db, {
          to: e, kind: 'welcome', subject: 'Welcome to Everything Valuable',
          body: `${first ? `Hi ${first},` : 'Hi,'}\n\nYour Everything Valuable account is ready. You can save items, set price alerts and, once you add a card, bid and use Make It Mine.\n\nStart browsing: ${SITE}/browse\n\nNew here? This explains how items sell, in a minute: ${SITE}/how-it-works`,
        }, e);
        return json({ ...u, is_test: isTestEmail(e, inbox) }, 200, { 'Set-Cookie': sessionCookie(token, expires) });
      }
      // Change password while signed in: needs the current one; other devices are signed out
      if (action === 'password' && method === 'POST') {
        if (!user) return fail(401, 'Sign in first');
        const { current, password } = await readJson(request);
        if (!(await checkPassword(db, user.email, current || ''))) return fail(400, 'That isn’t your current password.');
        if (!password || password.length < 8) return fail(400, 'Use a password of at least 8 characters.');
        if (password === current) return fail(400, 'Choose a password that’s different from your current one.');
        await setPassword(db, user.email, password);
        await db.prepare('DELETE FROM sessions WHERE email = ?').bind(user.email).run();
        const { token, expires } = await createSession(db, user.email);
        await deliver(db, {
          to: user.email, kind: 'password_changed', subject: 'Your Everything Valuable password was changed',
          body: `Your password was just changed, and other devices were signed out.\n\nIf this wasn't you, reset it now: ${SITE_URL}/login and choose "Forgot password?", then write to info@everythingvaluable.com.`,
        }, user.email);
        return json({ success: true }, 200, { 'Set-Cookie': sessionCookie(token, expires) });
      }
      if (action === 'logout') {
        await destroySession(db, request);
        return json({ success: true }, 200, { 'Set-Cookie': sessionCookie(null) });
      }
      return fail(404, 'Unknown auth route');
    }

    // ── records ────────────────────────────────────────────────────
    if (parts[0] === 'entities' && parts[1]) {
      const entity = parts[1];
      if (!/^[A-Z][A-Za-z]+$/.test(entity)) return fail(400, 'Bad entity name');
      const id = parts[2];
      const ctxBids = {};
      if (entity === 'Bid' && user && isSeller(user)) {
        for (const it of await s.filter('Item', { seller_email: user.email })) ctxBids[it.id] = it.seller_email;
      }
      // Lots show the seller's city and state (never the street address or the lot's private location)
      const sellerPlaces = {};
      if (entity === 'Item' && method === 'GET') {
        for (const p of await s.filter('SellerProfile', {})) sellerPlaces[String(p.user_email || '').toLowerCase()] = placeOf(p);
      }
      const view = (d) => sanitize(entity, user, d, { itemSellers: ctxBids, sellerPlaces });

      if (method === 'GET' && !id) {
        let query = {};
        try { query = JSON.parse(url.searchParams.get('q') || '{}'); } catch { return fail(400, 'Bad query'); }
        const sort = url.searchParams.get('sort') || '-created_date';
        const limit = Number(url.searchParams.get('limit')) || undefined;
        const docs = (await s.filter(entity, query, sort)).filter((d) => canRead(entity, user, d) && !hiddenTest(entity, d)).map(view);
        return json(limit ? docs.slice(0, limit) : docs);
      }
      if (method === 'GET' && id) {
        const d = await s.get(entity, id);
        if (!d || !canRead(entity, user, d) || hiddenTest(entity, d)) return fail(404, 'Not found');
        return json(view(d));
      }
      if (method === 'POST' && !id) {
        const body = await readJson(request);
        if (!canCreate(entity, user, body)) return fail(user ? 403 : 401, user ? 'Not allowed' : 'Sign in first');
        if (entity === 'Message' && !isAdmin(user)) { const problem = await messageProblem(s, user, body); if (problem) return fail(400, problem); }
        const d = await s.create(entity, stampOwnership(entity, user, body), user?.email || null);
        if (entity === 'SupportTicket') await ticketCreated(db, d).catch((e) => console.error('ticket email', e));
        if (entity === 'Message') await messageCreated(db, s, d).catch((e) => console.error('message email', e));
        return json(view(d));
      }
      if ((method === 'PATCH' || method === 'PUT') && id) {
        const cur = await s.get(entity, id);
        if (!cur) return fail(404, 'Not found');
        const patch = await readJson(request);
        if (!canWrite(entity, user, cur, patch)) return fail(user ? 403 : 401, user ? 'Not allowed' : 'Sign in first');
        // Ownership can't be handed to someone else from the browser
        if (!isAdmin(user)) for (const k of ['seller_email', 'user_email', 'buyer_email', 'created_by']) delete patch[k];
        const clean = entity === 'Item' ? cleanItemWrite(user, patch) : patch;
        if (entity === 'Item' && !isAdmin(user)) {
          const locked = statusChangeError(cur, clean) || (clean.status === 'draft' ? null : priceLockError(cur, clean)) || timingChangeError(cur, clean);
          if (locked) return fail(409, locked);
        }
        if (entity === 'Invoice') {
          const bad = isAdmin(user) ? null : invoicePatchError(cur, clean);
          if (bad) return fail(409, bad);
          return json(view(await s.update(entity, id, { ...clean, ...invoiceTotals({ ...cur, ...clean }) })));
        }
        // A description change after bids: recorded for bidders, who may then withdraw (server/lotChanges.js)
        const { notify, ...extra } = entity === 'Item' ? await recordLotChange(s, cur, clean) : {};
        const saved = await s.update(entity, id, { ...clean, ...extra });
        if (notify) await notifyLotChange(db, s, saved, notify).catch((e) => console.error('item change email', e));
        return json(view(saved));
      }
      if (method === 'DELETE' && id) {
        const cur = await s.get(entity, id);
        if (!cur) return json({ success: true });
        if (!canDelete(entity, user, cur)) {
          if (!user) return fail(401, 'Sign in first');
          if (entity === 'Item' && cur.seller_email === user.email) {
            return fail(403, ['sold', 'pending_review'].includes(cur.status)
              ? 'Sold items and items waiting on your decision can\'t be deleted.'
              : 'This item already has bids, so it can\'t be deleted. Contact Everything Valuable to withdraw it.');
          }
          return fail(403, 'Not allowed');
        }
        // Take a deleted lot out of everyone's saves too
        if (entity === 'Item') {
          for (const w of await s.filter('WatchlistItem', { item_id: id })) await s.remove('WatchlistItem', w.id);
        }
        return json(await s.remove(entity, id));
      }
      return fail(405, 'Method not allowed');
    }

    // ── backend functions ──────────────────────────────────────────
    if (parts[0] === 'functions' && parts[1] && method === 'POST') {
      const fn = FUNCTIONS[parts[1]];
      if (!fn) {
        if (parts[1] === 'generateInvoicePDF') return json({ error: 'PDF invoices are not available in the demo yet.' }, 501);
        return fail(404, `No function named ${parts[1]}`);
      }
      const body = await request.text();
      const req = new Request(request.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body || '{}' });
      req.__ev = { db, user };
      return await fn(req);
    }

    // ── catalog import ─────────────────────────────────────────────
    if (parts[0] === 'import') {
      if (!isSeller(user)) return fail(user ? 403 : 401, 'Sign in with a seller account to import a catalog.');
      const body = await readJson(request);
      if (parts[1] === 'liveauctioneers' && method === 'POST' && !parts[2]) {
        const out = await fetchCatalog(body.url);
        const [profile] = await s.filter('SellerProfile', { user_email: user.email });
        out.catalog.matches_account = !!profile && out.catalog.house.trim().toLowerCase() === String(profile.display_name || '').trim().toLowerCase();
        return json(out);
      }
      if (parts[1] === 'liveauctioneers' && parts[2] === 'details' && method === 'POST') {
        const ids = (Array.isArray(body.ids) ? body.ids : []).map(String).filter((x) => /^\d+$/.test(x)).slice(0, 40);
        return json(await fetchDetails(ids));
      }
      // Fill the single-item form from a screenshot of the seller's own inventory record
      if (parts[1] === 'screenshot' && method === 'POST') {
        const r = await readScreenshot(env, body.image);
        if (r.error) return fail(422, r.error);
        const f = r.fields;
        const text = [f.date, f.description].filter(Boolean).join(' ');
        const sort = f.title ? (await classifyLots(env, [{ id: 'one', title: f.title, text }])).one : null;
        return json({ fields: f, sort: sort || null });
      }
      // Sort lots into categories, subcategories and periods (Workers AI, with rules as the fallback)
      if (parts[1] === 'classify' && method === 'POST') {
        const lots = (Array.isArray(body.lots) ? body.lots : []).slice(0, 40).map((l) => ({ id: String(l.id), title: String(l.title || ''), text: String(l.text || ''), la: l.source === 'liveauctioneers' }));
        const facets = await fetchFacets(lots.filter((l) => l.la).map((l) => l.id));
        for (const l of lots) Object.assign(l, facets[l.id] || {});
        return json(await classifyLots(env, lots));
      }
      // Re-sorts listings already on the site, a batch at a time
      if (parts[1] === 'reclassify' && method === 'POST') {
        const offset = Math.max(0, Number(body.offset) || 0);
        const limit = Math.min(40, Math.max(1, Number(body.limit) || 20));
        const all = (await s.filter('Item', { seller_email: user.email }, 'created_date'));
        const batch = all.slice(offset, offset + limit);
        const lots = batch.map((i) => ({ id: i.id, title: i.title || '', text: i.description || '', ref: String(i.source_ref || '') }));
        const laIds = lots.filter((l) => l.ref.startsWith('liveauctioneers:')).map((l) => l.ref.split(':')[1]);
        const facets = await fetchFacets(laIds);
        for (const l of lots) if (l.ref.startsWith('liveauctioneers:')) Object.assign(l, facets[l.ref.split(':')[1]] || {});
        const res = await classifyLots(env, lots);
        for (const i of batch) {
          const r = res[i.id];
          if (!r) continue;
          await s.update('Item', i.id, { category: r.category, subcategory: r.subcategory, period: r.period || i.period || null, style: r.style || i.style || null, maker: i.maker || r.maker || '' });
        }
        return json({ ai: env.AI ? 'connected' : 'not connected', ai_error: classifier.lastError, done: offset + batch.length, total: all.length, next: offset + batch.length < all.length ? offset + batch.length : null, sample: batch.slice(0, 3).map((i) => ({ title: i.title, ...res[i.id] })) });
      }
      if (parts[1] === 'refresh' && method === 'POST') {
        return json(await refreshImported(db, user));
      }
      if (parts[1] === 'reserves' && method === 'POST') {
        try { return json(await applyReserves(db, user, body)); } catch (e) { return fail(e.status || 500, e.message); }
      }
      if (parts[1] === 'sales' && method === 'GET') {
        return json(await listSales(db, user));
      }
      if (parts[1] === 'approve' && method === 'POST') {
        const [profile] = await s.filter('SellerProfile', { user_email: user.email });
        return json(await approveLots(db, user, profile, body));
      }
      return fail(404, 'Unknown import route');
    }

    // ── test accounts: the test inbox setting, and clearing everything test accounts made ─
    if (parts[0] === 'admin' && parts[1] === 'test-inbox') {
      if (!isAdmin(user)) return fail(403, user ? `Only an admin can do this. You're signed in as ${user.email}: sign out and sign in as an admin.` : 'Sign in as an admin first.');
      if (method === 'GET') return json({ inbox });
      if (method === 'POST') {
        const v = String((await readJson(request)).inbox || '').trim().toLowerCase();
        if (v && !/^[^@\s+]+@[^@\s]+\.[^@\s]+$/.test(v)) return fail(400, 'Enter a plain email address, without a + part.');
        const [row] = await s.filter('Setting', { key: 'test_inbox' });
        if (row) await s.update('Setting', row.id, { value: v }); else await s.create('Setting', { key: 'test_inbox', value: v }, user.email);
        forgetTestInbox();
        return json({ inbox: v || null });
      }
    }
    // The full end-to-end test (server/testRun.js), run as the signed-in admin
    if (parts[0] === 'admin' && parts[1] === 'full-test' && method === 'POST') {
      if (!isAdmin(user)) return fail(403, user ? `Only an admin can do this. You're signed in as ${user.email}: sign out and sign in as an admin.` : 'Sign in as an admin first.');
      if (!inbox) return fail(400, 'Set a test inbox first.');
      return json(await runFullTest({ db, env, handle, adminCookie: request.headers.get('Cookie') || '' }));
    }
    // Admin › Support Tickets: reply by email, status, priority, private notes
    if (parts[0] === 'admin' && parts[1] === 'ticket' && method === 'POST') {
      if (!isAdmin(user)) return fail(403, 'Not allowed');
      const r = await ticketUpdate(db, s, user, await readJson(request));
      return r.error ? fail(400, r.error) : json(r.ticket);
    }
    if (parts[0] === 'admin' && parts[1] === 'take-down' && method === 'POST') {
      if (!isAdmin(user)) return fail(403, 'Not allowed');
      const r = await takeDown(db, s, user, await readJson(request));
      return r.error ? fail(400, r.error) : json(r);
    }
    // Admin › Settings › Photo cutout test: one stored photo with its background removed (Cloudflare Images).
    // Nothing is saved; this only shows what a cutout would look like.
    // Sellers use the same thing from the item editor's cover photo studio (/api/cutout/<photo id>)
    if (((parts[0] === 'admin' && parts[1] === 'cutout' && parts[2]) || (parts[0] === 'cutout' && parts[1])) && method === 'GET') {
      if (parts[0] === 'cutout') parts = ['admin', 'cutout', parts[1]];
      if (!isAdmin(user) && !isSeller(user)) return fail(403, 'Not allowed');
      if (!env.IMAGES && !env.AI) return fail(501, 'Cutouts are not connected yet: the site needs an Images or Workers AI binding in Cloudflare.');
      const png = (body) => new Response(body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=86400' } });
      const toBytes = (d) => (d instanceof ArrayBuffer ? new Uint8Array(d) : Uint8Array.from(d || []));
      // A cutout is made once and kept, so looking again costs nothing
      const kept = await db.prepare('SELECT data FROM files WHERE id = ?').bind(`cut_${parts[2]}`).first();
      if (kept) return png(toBytes(kept.data));
      let bytes;
      if (env.FILES) { const obj = await env.FILES.get(parts[2]); bytes = obj ? new Uint8Array(await obj.arrayBuffer()) : null; }
      else { const r = await db.prepare('SELECT data FROM files WHERE id = ?').bind(parts[2]).first(); bytes = r ? toBytes(r.data) : null; }
      if (!bytes) return fail(404, 'Photo not found');
      try {
        let out;
        if (env.IMAGES) {
          const made = await env.IMAGES.input(new Blob([bytes]).stream()).transform({ segment: 'foreground' }).transform({ width: 1000, height: 1000, fit: 'scale-down' }).output({ format: 'image/png' });
          out = new Uint8Array(await made.response().arrayBuffer());
        } else {
          // Workers AI (Bria background removal): takes the photo as base64 and answers with a link to the PNG
          let b64 = ''; for (let i = 0; i < bytes.length; i += 0x8000) b64 += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          const res = await env.AI.run('bria/remove-background', { image: btoa(b64) });
          const link = res?.result?.image || res?.image;
          if (!link) throw new Error(`no image came back (${JSON.stringify(res).slice(0, 200)})`);
          out = new Uint8Array(await (await fetch(link)).arrayBuffer());
        }
        if (out.length < 900000) await db.prepare('INSERT OR REPLACE INTO files (id, type, name, data, created) VALUES (?, ?, ?, ?, ?)').bind(`cut_${parts[2]}`, 'image/png', 'cutout.png', out.buffer, new Date().toISOString()).run().catch(() => {});
        return png(out);
      } catch (e) { return fail(422, `Cloudflare could not cut this photo out: ${e.message}`); }
    }
    // Admin › Marketplace Health: when the sale clock last ran, and email delivery
    if (parts[0] === 'admin' && parts[1] === 'health' && method === 'GET') {
      if (!isAdmin(user)) return fail(403, 'Not allowed');
      const day = Date.now() - 86400000;
      const mail = (await s.all('EmailLog')).filter((e) => new Date(e.created_date).getTime() > day);
      return json({
        last_tick: Number(await s.getMeta('last_tick')) || null,
        email_24h: { total: mail.length, sent: mail.filter((e) => e.sent).length, failed: mail.filter((e) => !e.sent && e.error).length, logged_only: mail.filter((e) => !e.sent && !e.error).length },
        email_errors: mail.filter((e) => !e.sent && e.error).slice(-10).map((e) => ({ to: e.to, subject: e.subject, error: e.error, at: e.created_date })),
        mailer_connected: !!env.MAILER,
      });
    }
    if (parts[0] === 'admin' && parts[1] === 'clear-test' && method === 'POST') {
      if (!isAdmin(user)) return fail(403, user ? `Only an admin can do this. You're signed in as ${user.email}: sign out and sign in as an admin.` : 'Sign in as an admin first.');
      if (!inbox) return fail(400, 'Set a test inbox first.');
      return json(await clearTestData(db, s, inbox));
    }

    // ── a test email, so staff can check sending works (admins only, to their own address) ─
    if (parts[0] === 'admin' && parts[1] === 'test-email' && method === 'POST') {
      if (!isAdmin(user)) return fail(403, user ? `Only an admin can do this. You're signed in as ${user.email}: sign out and sign in as an admin.` : 'Sign in as an admin first.');
      const r = await deliver(db, { to: user.email, subject: 'Test email from Everything Valuable', body: `This is a test from the site, sent ${new Date().toUTCString()}.\n\nIf you can read this, email sending works.`, kind: 'test' }, user.email);
      return json(r);
    }

    // ── emails asked for from the browser: logged only, never sent (anyone could write them) ─
    if (parts[0] === 'integrations' && parts[1] === 'SendEmail' && method === 'POST') {
      const { to, subject, body, from_name } = await readJson(request);
      if (!to || String(body || '').length > 20000) return fail(400, 'Bad email');
      await s.create('EmailLog', { to, subject, body, from_name: from_name || 'Everything Valuable', sent: false }, user.email);
      return json({ success: true, logged: true });
    }

    // ── uploaded files ─────────────────────────────────────────────
    if (parts[0] === 'files') {
      if (method === 'POST') {
        if (!user) return fail(401, 'Sign in first');
        const form = await request.formData();
        const file = form.get('file');
        if (!file || typeof file === 'string') return fail(400, 'No file');
        if (file.size > 900000 && !env.FILES) return fail(413, 'Images must be under 900 KB until photo storage (R2) is connected.');
        const fid = crypto.randomUUID().replace(/-/g, '');
        if (env.FILES) await env.FILES.put(fid, file.stream(), { httpMetadata: { contentType: file.type } });
        else await db.prepare('INSERT INTO files (id, type, name, data, created) VALUES (?, ?, ?, ?, ?)')
          .bind(fid, file.type || 'application/octet-stream', file.name || '', await file.arrayBuffer(), new Date().toISOString()).run();
        return json({ file_url: `/api/files/${fid}` }); // relative, so photos work on any of the site's addresses
      }
      if (method === 'GET' && parts[1]) {
        if (env.FILES) {
          const obj = await env.FILES.get(parts[1]);
          if (!obj) return fail(404, 'Not found');
          return new Response(obj.body, { headers: { 'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000, immutable' } });
        }
        const r = await db.prepare('SELECT type, data FROM files WHERE id = ?').bind(parts[1]).first();
        if (!r) return fail(404, 'Not found');
        // D1 hands BLOBs back as an array of numbers (or an ArrayBuffer): turn either into real bytes
        const bytes = r.data instanceof ArrayBuffer ? new Uint8Array(r.data) : Uint8Array.from(r.data || []);
        return new Response(bytes, { headers: { 'Content-Type': r.type, 'Cache-Control': 'public, max-age=31536000, immutable' } });
      }
    }

    return fail(404, 'Not found');
  } catch (e) {
    console.error(e);
    return fail(e.status || 500, e.message || 'Server error');
  }
}
