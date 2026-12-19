import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import AdminShell from '@/components/admin/AdminShell';
import { base44 } from '@/api/base44Client';
import { callFunction } from '@/lib/callFunction';

const TABS = [
  ['pending', 'Waiting'],
  ['needs_more_info', 'Asked for more'],
  ['approved', 'Approved'],
  ['rejected', 'Turned down'],
];
const TYPE = { gallery: 'Gallery', dealer: 'Dealer', auction_house: 'Auction house', estate: 'Estate', other: 'Other', individual: 'Individual' };
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

function Row({ label, value, href }) {
  if (!value) return null;
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="m-0 break-words">{href ? <a href={href} target="_blank" rel="noreferrer" className="underline underline-offset-2">{value}</a> : value}</dd>
    </div>
  );
}

// One application: the details, and approve / ask for more / turn down with a note that goes in the email
function Application({ app, onDone }) {
  const [mode, setMode] = useState(null); // 'needs_more_info' | 'reject'
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const open = ['pending', 'needs_more_info'].includes(app.application_status);

  const act = async (action) => {
    if (action === 'approve' && !window.confirm(`Approve ${app.full_name} as a seller? They get seller access and an approval email.`)) return;
    setBusy(true); setError('');
    try {
      await callFunction('adminApproveRejectSeller', {
        application_id: app.id, action,
        ...(action === 'reject' ? { rejection_reason: note } : { admin_notes: note }),
      });
      setMode(null); setNote('');
      onDone();
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  };

  return (
    <article className="rounded-xl border border-border bg-card p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">{app.business_name || app.full_name}</h3>
          <p className="text-sm text-muted-foreground">{[app.business_name ? app.full_name : null, TYPE[app.seller_type] || app.seller_type, `applied ${when(app.submitted_at || app.created_date)}`].filter(Boolean).join(' · ')}</p>
        </div>
        {app.is_test && <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Test account</span>}
      </header>
      <dl className="mt-4 space-y-1.5">
        <Row label="Account" value={app.user_email} />
        {app.email && app.email !== app.user_email && <Row label="Contact email" value={app.email} />}
        <Row label="Phone" value={app.phone} />
        <Row label="Website" value={app.business_website} href={app.business_website && (/^https?:/.test(app.business_website) ? app.business_website : `https://${app.business_website}`)} />
        <Row label="Address" value={app.address} />
        <Row label="Specialty" value={app.specialty} />
        <Row label="Typical value" value={app.value_range} />
        <Row label="Their note" value={app.message} />
        {app.reviewed_at && <Row label="Decided" value={`${when(app.reviewed_at)} by ${app.reviewed_by}`} />}
        <Row label="Our note" value={app.admin_notes} />
        <Row label="Reason" value={app.rejection_reason} />
      </dl>

      {open && !mode && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => act('approve')} className="inline-flex h-9 items-center rounded-lg bg-foreground px-3 text-sm font-medium text-background disabled:opacity-50">{busy ? 'Working…' : 'Approve'}</button>
          <button type="button" disabled={busy} onClick={() => setMode('needs_more_info')} className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm font-medium">Ask for more information</button>
          <button type="button" disabled={busy} onClick={() => setMode('reject')} className="inline-flex h-9 items-center rounded-lg border border-red-300 px-3 text-sm font-medium text-red-700 hover:bg-red-50">Turn down</button>
        </div>
      )}
      {mode && (
        <div className="mt-4 space-y-2">
          <label className="block text-sm font-medium" htmlFor={`note-${app.id}`}>
            {mode === 'reject' ? 'Reason (goes in the email to them; optional)' : 'What do you need from them? (goes in the email)'}
          </label>
          <textarea id={`note-${app.id}`} rows={3} value={note} onChange={(e) => setNote(e.target.value)} className="w-full rounded-lg border border-border bg-background p-2 text-sm" />
          <div className="flex gap-2">
            <button type="button" disabled={busy || (mode === 'needs_more_info' && !note.trim())} onClick={() => act(mode)}
              className={`inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium text-white disabled:opacity-50 ${mode === 'reject' ? 'bg-red-700' : 'bg-foreground'}`}>
              {busy ? 'Sending…' : mode === 'reject' ? 'Turn down and email them' : 'Send the request'}
            </button>
            <button type="button" onClick={() => { setMode(null); setNote(''); }} className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm">Cancel</button>
          </div>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </article>
  );
}

export default function AdminSellers() {
  const [tab, setTab] = useState('pending');
  const queryClient = useQueryClient();
  const { data: apps = [], isLoading } = useQuery({
    queryKey: ['admin-seller-apps'],
    queryFn: () => base44.entities.SellerApplication.filter({}, '-created_date'),
  });
  const { data: inbox } = useQuery({
    queryKey: ['admin-test-inbox'],
    queryFn: () => import('@/api/evClient').then(({ ev }) => ev.request('GET', '/admin/test-inbox')).then((r) => r.inbox),
  });
  const isTest = (email) => {
    if (!inbox || !email) return false;
    const [local, domain] = inbox.split('@');
    const e = email.toLowerCase();
    return e.endsWith('@' + domain) && e.startsWith(local + '+');
  };
  const rows = apps.map((a) => ({ ...a, is_test: isTest(a.user_email) }));
  const count = (k) => rows.filter((a) => a.application_status === k).length;
  const shown = rows.filter((a) => a.application_status === tab);

  return (
    <AdminShell
      pageTitle="Seller Approval Center"
      pageSubtitle="Review seller applications, verify account details, and approve marketplace access."
    >
      <div className="max-w-3xl space-y-4">
        <div className="flex flex-wrap gap-2" role="tablist">
          {TABS.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm ${tab === k ? 'border-foreground bg-foreground text-background' : 'border-border'}`}>
              {label} <span className="opacity-60">{count(k)}</span>
            </button>
          ))}
        </div>
        {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p>
          : shown.length === 0 ? <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{tab === 'pending' ? 'No applications waiting.' : 'None here.'}</p>
            : shown.map((a) => <Application key={a.id} app={a} onDone={() => queryClient.invalidateQueries({ queryKey: ['admin-seller-apps'] })} />)}
      </div>
    </AdminShell>
  );
}
