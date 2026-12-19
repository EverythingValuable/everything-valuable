import React, { useState } from 'react';
import AdminShell from '@/components/admin/AdminShell';
import { ev } from '@/api/evClient';
import { base44 } from '@/api/base44Client';
import { finishCutout } from '@/lib/studioShadow';

// Email: a button that sends a test to the signed-in admin, to check that sending works end to end
function EmailCheck() {
  const [state, setState] = useState(null);
  const send = async () => {
    setState({ busy: true });
    try {
      const r = await ev.request('POST', '/admin/test-email');
      setState(r.sent ? { ok: true, text: 'Sent. Check your inbox (and spam) in a minute.' }
        : { ok: false, text: r.error ? `Not sent: ${r.error}` : 'Not sent: email sending isn’t connected yet (the site only logged it).' });
    } catch (e) {
      setState({ ok: false, text: e.message });
    }
  };
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="text-base font-semibold">Email</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        The site sends from notifications@mail.everythingvaluable.com through Cloudflare Email Service. Replies go to info@everythingvaluable.com.
      </p>
      <button type="button" onClick={send} disabled={state?.busy}
        className="mt-3 inline-flex h-9 items-center rounded-lg bg-foreground px-3 text-sm font-medium text-background disabled:opacity-50">
        {state?.busy ? 'Sending…' : 'Send me a test email'}
      </button>
      {state?.text && <p className={`mt-2 text-sm ${state.ok ? 'text-green-700' : 'text-red-700'}`}>{state.text}</p>}
    </section>
  );
}

// Test accounts: the inbox whose + variations are test accounts, and clearing what they made
function TestAccounts() {
  const [inbox, setInbox] = useState("");
  const [saved, setSaved] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState("");
  React.useEffect(() => { ev.request('GET', '/admin/test-inbox').then((r) => { setInbox(r.inbox || ""); setSaved(r.inbox || null); }).catch(() => {}); }, []);
  const save = async () => {
    setBusy("save"); setMsg(null);
    try { const r = await ev.request('POST', '/admin/test-inbox', { inbox }); setSaved(r.inbox); setMsg({ ok: true, text: r.inbox ? 'Saved.' : 'Test accounts are off.' }); }
    catch (e) { setMsg({ ok: false, text: e.message }); }
    setBusy("");
  };
  const clear = async () => {
    if (!window.confirm(`Delete every test account (${saved.replace('@', '+…@')}) and everything they made: items, bids, invoices, fees, messages and emails? Real accounts and items aren’t touched. This can’t be undone.`)) return;
    setBusy("clear"); setMsg(null);
    try {
      const r = await ev.request('POST', '/admin/clear-test');
      const n = Object.values(r.removed || {}).reduce((a, b) => a + b, 0);
      setMsg({ ok: true, text: `Cleared ${r.lots} test item${r.lots === 1 ? '' : 's'} and ${n} record${n === 1 ? '' : 's'} in all.` });
    } catch (e) { setMsg({ ok: false, text: e.message }); }
    setBusy("");
  };
  const [local, domain] = (saved || 'you@icloud.com').split('@');
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="text-base font-semibold">Test accounts</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Every account at a + variation of this inbox is a test account: {local}+dealer@{domain}, {local}+buyer1@{domain} and so on all deliver to one inbox.
        Test accounts and their lots are hidden from everyone else, test lots run on a fast clock (an hour passes in a minute),
        and test buyers use pretend cards: a card ending 0002 is always declined, any other works.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <input value={inbox} onChange={(e) => setInbox(e.target.value)} placeholder="you@icloud.com" aria-label="Test inbox"
          className="h-9 min-w-[16rem] flex-1 rounded-lg border border-border bg-background px-3 text-sm" />
        <button type="button" onClick={save} disabled={!!busy} className="inline-flex h-9 items-center rounded-lg bg-foreground px-3 text-sm font-medium text-background disabled:opacity-50">{busy === "save" ? "Saving…" : "Save"}</button>
      </div>
      {saved && (
        <button type="button" onClick={clear} disabled={!!busy} className="mt-4 inline-flex h-9 items-center rounded-lg border border-red-300 px-3 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">
          {busy === "clear" ? "Clearing…" : "Clear all test data"}
        </button>
      )}
      {msg && <p className={`mt-2 text-sm ${msg.ok ? 'text-green-700' : 'text-red-700'}`}>{msg.text}</p>}
    </section>
  );
}

// Runs every journey end to end with test accounts, and shows what happened (server/testRun.js)
function FullTest() {
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const run = async () => {
    if (!window.confirm('Run the full test? It clears earlier test data, then plays a dealer and five buyers through every journey. About 35 emails go to your test inbox, plus one to info@. Real accounts and items are not touched.')) return;
    setBusy(true); setError(''); setReport(null);
    try { setReport(await ev.request('POST', '/admin/full-test')); }
    catch (e) { setError(e.message); }
    setBusy(false);
  };
  const passed = report?.steps?.filter((x) => x.ok).length || 0;
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="text-base font-semibold">Full test</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Plays a test dealer and five test buyers through everything: sign-up, application and approval, listing, bidding and outbid,
        a description change and a withdrawn bid, a preview win, Make It Mine (cancelled, then bought), offers under the reserve
        (accepted and declined), declined cards (fixed, and left to lapse), invoices sent and paid, and a password reset.
        Every email is real and goes to your test inbox. Emails go out a couple of seconds apart, so it takes about two minutes.
      </p>
      <button type="button" onClick={run} disabled={busy} className="mt-3 inline-flex h-9 items-center rounded-lg bg-foreground px-3 text-sm font-medium text-background disabled:opacity-50">
        {busy ? 'Running… (about two minutes)' : 'Run the full test'}
      </button>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      {report && (
        <div className="mt-4 space-y-4">
          <p className={`text-sm font-semibold ${report.ok ? 'text-green-700' : 'text-red-700'}`}>
            {report.ok ? `All ${passed} steps passed.` : `${passed} of ${report.steps.length} steps passed.`} {report.emails?.length || 0} emails sent{report.emails?.some((e) => !e.sent) ? `, ${report.emails.filter((e) => !e.sent).length} failed` : ''}.
          </p>
          <ol className="space-y-1 text-sm">
            {report.steps.map((x, i) => (
              <li key={i} className="flex gap-2">
                <span className={x.ok ? 'text-green-700' : 'text-red-700'}>{x.ok ? '✓' : '✗'}</span>
                <span>{x.step}{x.note && <span className="text-muted-foreground"> · {x.note}</span>}</span>
              </li>
            ))}
          </ol>
          {report.emails?.length > 0 && (
            <details>
              <summary className="cursor-pointer text-sm font-medium">The {report.emails.length} emails, in order</summary>
              <ul className="mt-2 space-y-1 text-sm">
                {report.emails.map((e, i) => (
                  <li key={i}><span className="text-muted-foreground">{e.to}</span> · {e.subject}{!e.sent && <span className="text-red-700"> · not sent{e.error ? `: ${e.error}` : ''}</span>}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}

// A cut-out centred on the tile the way the cover photo studio makes it (no shadow by default)
function StudioTile({ src }) {
  const [url, setUrl] = React.useState("");
  React.useEffect(() => {
    const im = new Image();
    im.onload = () => { try { setUrl(finishCutout(im, { side: 900, finish: null }).toDataURL("image/jpeg", 0.9)); } catch { setUrl(""); } };
    im.src = src;
  }, [src]);
  return url ? <img src={url} alt="" className="h-full w-full object-contain mix-blend-multiply" /> : null;
}

// Photo cutouts: shows each live item's first photo as it is now and with its background removed, so we can judge
// whether automatic cutouts are good enough to use. Nothing is saved or changed.
function CutoutTest() {
  const [rows, setRows] = React.useState(null);
  const [error, setError] = React.useState("");
  const start = async () => {
    setError("");
    try {
      const items = await base44.entities.Item.filter({ status: ["first_bids", "buy_now", "prisometer"] }, "-created_date", 50);
      const own = (items || []).filter((i) => /\/api\/files\//.test(i.images?.[0] || "")).slice(0, 6);
      if (!own.length) { setError("No items with photos stored on the site."); return; }
      const probe = await fetch(`/api/admin/cutout/${own[0].images[0].split("/").pop()}`, { credentials: "include" });
      if (!probe.ok) { setError((await probe.json().catch(() => ({}))).error || `Cloudflare answered ${probe.status}.`); return; }
      setRows(own);
    } catch (e) { setError(e.message); }
  };
  return (
    <section className="rounded-xl border border-border bg-white p-6">
      <h2 className="text-lg font-semibold">Photo cutout test</h2>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">See your item photos with the background removed automatically. This is only a preview: nothing is saved and the site keeps using the original photos.</p>
      {!rows && <button type="button" onClick={start} className="mt-4 inline-flex h-9 items-center rounded-lg bg-neutral-900 px-4 text-sm font-medium text-white hover:bg-black">Try cutouts on live items</button>}
      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
      {rows && (
        <ul className="mt-5 space-y-6">
          {rows.map((i) => {
            const id = i.images[0].split("/").pop();
            return (
              <li key={i.id}>
                <p className="mb-2 text-sm font-medium">{i.title}</p>
                <div className="grid grid-cols-3 gap-3">
                  <figure><div className="aspect-square bg-[#f4f3f1]"><img src={i.images[0]} alt="" className="h-full w-full object-contain p-4 mix-blend-multiply" /></div><figcaption className="mt-1 text-xs text-muted-foreground">Now (original, blended)</figcaption></figure>
                  <figure><div className="aspect-square bg-[#f4f3f1]"><img src={`/api/admin/cutout/${id}`} alt="" loading="lazy" className="h-full w-full object-contain p-4" /></div><figcaption className="mt-1 text-xs text-muted-foreground">Cutout on the grey tile</figcaption></figure>
                  <figure><div className="aspect-square bg-[#f4f3f1]"><StudioTile src={`/api/admin/cutout/${id}`} /></div><figcaption className="mt-1 text-xs text-muted-foreground">Studio version (centred, no shadow)</figcaption></figure>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default function AdminSettings() {
  return (
    <AdminShell
      pageTitle="Settings"
      pageSubtitle="Configure platform settings and system parameters."
    >
      <div className="max-w-2xl space-y-4">
        <EmailCheck />
        <TestAccounts />
        <FullTest />
        <CutoutTest />
      </div>
    </AdminShell>
  );
}
