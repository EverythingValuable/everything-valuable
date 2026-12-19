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

export default function AdminSettings() {
  return (
    <AdminShell
      pageTitle="Settings"
      pageSubtitle="Configure platform settings and system parameters."
    >
      <div className="max-w-2xl space-y-4">
        <EmailCheck />
      </div>
    </AdminShell>
  );
}
