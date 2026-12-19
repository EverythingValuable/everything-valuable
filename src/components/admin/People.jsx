// Admin › Users and Admin › Admin Roles: everyone with an account, what they've done, and the account controls.
import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { callFunction } from "@/lib/callFunction";
import { Pill, Stat, Stats, Table, Toolbar, useAll, day, ago, money, matches, useTestInbox, btnDark, btnLine, btnRed, linkClass } from "./kit";

export const ROLE = { buyer: "Buyer", pending_seller: "Applied to sell", seller: "Seller", admin: "Admin", super_admin: "Super admin" };
const ACCOUNT = { active: ["Active", "good"], suspended: ["Suspended", "bad"], locked: ["Locked", "bad"], deleted: ["Deleted", "plain"] };

function useMe() {
  return useQuery({ queryKey: ["admin-me"], queryFn: () => base44.auth.me(), staleTime: 300000 }).data;
}

function Person({ u, activity, onClose, onSaved }) {
  const me = useMe();
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState(u.admin_notes || "");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const self = me?.email === u.email;
  const run = async (what, updates) => {
    setBusy(what); setError("");
    try { await callFunction("adminUpdateUser", { target_user_id: u.id, updates, reason }); setReason(""); onSaved(); }
    catch (e) { setError(e.message); }
    setBusy("");
  };
  const a = activity;
  const [st, tone] = ACCOUNT[u.account_status || "active"] || ACCOUNT.active;
  return (
    <aside className="space-y-4 rounded-xl border border-border bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{u.full_name || u.email}</h2>
          <p className="text-sm text-muted-foreground">{u.email}</p>
          <div className="mt-2 flex flex-wrap gap-1.5"><Pill>{ROLE[u.role] || u.role}</Pill><Pill tone={tone}>{st}</Pill></div>
        </div>
        <button type="button" onClick={onClose} className="text-sm text-muted-foreground hover:text-black" aria-label="Close">Close</button>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <dt className="text-muted-foreground">Joined</dt><dd>{day(u.created_date)}</dd>
        <dt className="text-muted-foreground">Bids placed</dt><dd>{a.bids}</dd>
        <dt className="text-muted-foreground">Items won</dt><dd>{a.won} {a.wonTotal ? `(${money(a.wonTotal, false)})` : ""}</dd>
        <dt className="text-muted-foreground">Card on file</dt><dd>{a.card ? `ending ${a.card}` : "No"}</dd>
        {(u.role === "seller" || a.listed > 0) && <><dt className="text-muted-foreground">Items listed</dt><dd>{a.listed} ({a.sold} sold)</dd></>}
        <dt className="text-muted-foreground">Support messages</dt><dd>{a.tickets}</dd>
      </dl>
      {u.role === "seller" && <p className="text-sm"><Link to={`/seller/profile?seller=${encodeURIComponent(u.email)}`} target="_blank" className={linkClass}>Open their storefront</Link></p>}

      <div className="space-y-2 border-t border-border pt-4">
        <label htmlFor="notes" className="text-sm font-medium">Private notes</label>
        <textarea id="notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-lg border border-border p-2 text-sm" placeholder="Only admins see these." />
        <button type="button" className={btnLine} disabled={busy || notes === (u.admin_notes || "")} onClick={() => run("notes", { admin_notes: notes })}>Save notes</button>
      </div>

      {!self && (
        <div className="space-y-2 border-t border-border pt-4">
          <label htmlFor="reason" className="text-sm font-medium">Reason (kept in the activity log)</label>
          <input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} className="h-9 w-full rounded-lg border border-border px-3 text-sm" placeholder="For example: chargeback on item EV-100123" />
          <div className="flex flex-wrap gap-2">
            {(u.account_status || "active") === "active"
              ? <button type="button" className={btnRed} disabled={!!busy || !reason.trim()} onClick={() => run("suspend", { account_status: "suspended" })}>{busy === "suspend" ? "Suspending…" : "Suspend account"}</button>
              : <button type="button" className={btnDark} disabled={!!busy} onClick={() => run("restore", { account_status: "active" })}>{busy === "restore" ? "Restoring…" : "Reactivate account"}</button>}
          </div>
          <p className="text-xs text-muted-foreground">A suspended account is signed out at once and can't sign in, bid or sell until reactivated.</p>
          {me?.role === "super_admin" && (
            <label className="block pt-2 text-sm">Role{" "}
              <select value={u.role} disabled={!!busy} onChange={(e) => run("role", { role: e.target.value })} className="ml-1 h-9 rounded-lg border border-border bg-white px-2">
                {Object.entries(ROLE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      {self && <p className="border-t border-border pt-4 text-xs text-muted-foreground">This is your account. Another admin has to change its role or status.</p>}
      {error && <p className="text-sm text-red-700">{error}</p>}
    </aside>
  );
}

export function useActivity() {
  const bids = useAll("Bid").data || [];
  const items = useAll("Item").data || [];
  const tickets = useAll("SupportTicket").data || [];
  const buyers = useAll("BuyerProfile").data || [];
  return useMemo(() => {
    const by = {};
    const get = (e) => (by[String(e || "").toLowerCase()] ||= { bids: 0, won: 0, wonTotal: 0, listed: 0, sold: 0, tickets: 0, card: null });
    for (const b of bids) if (b.status !== "retracted") get(b.bidder_email).bids++;
    for (const i of items) {
      if (i.seller_email) { const s = get(i.seller_email); s.listed++; if (i.status === "sold") s.sold++; }
      if (i.status === "sold" && i.sold_to_email) { const w = get(i.sold_to_email); w.won++; w.wonTotal += Number(i.sold_price || 0); }
    }
    for (const t of tickets) get(t.user_email).tickets++;
    for (const p of buyers) {
      const last4 = (String(p.payment_method_label || p.card_label || "").match(/(\d{4})\s*$/) || [])[1];
      if (last4) get(p.user_email || p.created_by).card = last4;
    }
    return (email) => get(email);
  }, [bids, items, tickets, buyers]);
}

export default function People({ admins = false }) {
  const { data: users = [], isLoading } = useAll("User");
  const activity = useActivity();
  const isTest = useTestInbox();
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [openId, setOpenId] = useState(null);
  const isAdmin = (u) => ["admin", "super_admin"].includes(u.role);
  const pool = admins ? users.filter(isAdmin) : users;
  const count = (f) => pool.filter(f).length;
  const FILTERS = admins ? null : [
    ["all", "Everyone", pool.length], ["buyer", "Buyers", count((u) => u.role === "buyer")], ["seller", "Sellers", count((u) => u.role === "seller")],
    ["admin", "Admins", count(isAdmin)], ["suspended", "Suspended", count((u) => ["suspended", "locked"].includes(u.account_status))], ["test", "Test accounts", count((u) => isTest(u.email))],
  ];
  const rows = pool.filter((u) => filter === "all" ? true : filter === "admin" ? isAdmin(u) : filter === "suspended" ? ["suspended", "locked"].includes(u.account_status) : filter === "test" ? isTest(u.email) : u.role === filter)
    .filter((u) => matches(q, u.email, u.full_name));
  const real = users.filter((u) => !isTest(u.email));
  const open = users.find((u) => u.id === openId);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-all", "User"] });

  return (
    <div className="space-y-6">
      {!admins && (
        <Stats>
          <Stat label="Accounts" value={real.length} note={users.length > real.length ? `plus ${users.length - real.length} test accounts` : undefined} />
          <Stat label="Sellers" value={real.filter((u) => u.role === "seller").length} />
          <Stat label="New in 30 days" value={real.filter((u) => Date.now() - new Date(u.created_date).getTime() < 30 * 86400000).length} />
          <Stat label="Suspended" value={real.filter((u) => ["suspended", "locked"].includes(u.account_status)).length} tone={real.some((u) => u.account_status === "suspended") ? "warn" : undefined} />
        </Stats>
      )}
      {admins && (
        <p className="max-w-2xl text-sm text-muted-foreground">
          Admins can approve sellers, answer support, and suspend accounts. Only a super admin can make someone an admin or take it away: open a person under Users and change their role. Nobody can change their own role.
        </p>
      )}
      <Toolbar search={q} onSearch={setQ} placeholder="Search name or email" filters={FILTERS} filter={filter} onFilter={setFilter} />
      <div className={open ? "grid gap-4 lg:grid-cols-[1fr_24rem]" : ""}>
        {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : (
          <Table rows={rows} onRow={(u) => setOpenId(u.id)} empty="No accounts match." columns={[
            { key: "name", label: "Person", render: (u) => <div><p className="font-medium">{u.full_name || "—"}</p><p className="text-xs text-muted-foreground">{u.email}{isTest(u.email) ? " · test" : ""}</p></div> },
            { key: "role", label: "Role", render: (u) => ROLE[u.role] || u.role },
            { key: "status", label: "Account", render: (u) => { const [l, t] = ACCOUNT[u.account_status || "active"] || ACCOUNT.active; return <Pill tone={t}>{l}</Pill>; } },
            { key: "bids", label: "Bids", align: "right", render: (u) => activity(u.email).bids },
            { key: "won", label: "Won", align: "right", render: (u) => activity(u.email).won },
            { key: "joined", label: "Joined", render: (u) => ago(u.created_date) },
          ]} />
        )}
        {open && <Person key={open.id + (open.updated_date || "")} u={open} activity={activity(open.email)} onClose={() => setOpenId(null)} onSaved={refresh} />}
      </div>
    </div>
  );
}
