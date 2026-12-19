import React, { useState } from 'react';
import AdminShell from '@/components/admin/AdminShell';
import { ev } from '@/api/evClient';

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
    if (!window.confirm(`Delete every test account (${saved.replace('@', '+…@')}) and everything they made: lots, bids, invoices, fees, messages and emails? Real accounts and lots aren’t touched. This can’t be undone.`)) return;
    setBusy("clear"); setMsg(null);
    try {
      const r = await ev.request('POST', '/admin/clear-test');
      const n = Object.values(r.removed || {}).reduce((a, b) => a + b, 0);
      setMsg({ ok: true, text: `Cleared ${r.lots} test lot${r.lots === 1 ? '' : 's'} and ${n} record${n === 1 ? '' : 's'} in all.` });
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

export default function AdminSettings() {
  return (
    <AdminShell
      pageTitle="Settings"
      pageSubtitle="Configure platform settings and system parameters."
    >
      <div className="max-w-2xl space-y-4">
        <EmailCheck />
        <TestAccounts />
      </div>
    </AdminShell>
  );
}
