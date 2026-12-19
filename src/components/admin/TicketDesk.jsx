// Support tickets and disputes: a list on the left, the open ticket on the right with the conversation,
// an emailed reply, status, priority and private notes.
import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ev } from "@/api/evClient";
import { Pill, Toolbar, useAll, ago, dayTime, matches, btnDark, btnLine, linkClass, useTestInbox } from "./kit";

export const CATEGORY = {
  bidding_issue: "Bidding", prisometer_issue: "PRI$OMETER", payment_issue: "Payment", invoice_issue: "Invoice",
  shipping_pickup: "Shipping or pickup", dispute: "Dispute", seller_application: "Seller application",
  login_access: "Sign-in", technical: "Technical problem", other: "Other",
};
const STATUS = {
  open: ["Open", "bad"], in_progress: ["Working on it", "warn"], waiting_on_user: ["Waiting on them", "info"],
  resolved: ["Resolved", "good"], closed: ["Closed", "plain"],
};
const PRIORITY = { urgent: ["Urgent", "bad"], high: ["High", "warn"], medium: ["Normal", "plain"], low: ["Low", "plain"] };
const OPEN = ["open", "in_progress", "waiting_on_user"];

function Ticket({ t, onSaved }) {
  const [reply, setReply] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const save = async (what, body) => {
    setBusy(what); setError("");
    try { await ev.request("POST", "/admin/ticket", { id: t.id, ...body }); setReply(""); setNote(""); onSaved(); }
    catch (e) { setError(e.message); }
    setBusy("");
  };
  const thread = [
    { from: "them", by: t.user_name || t.user_email, text: t.description, at: t.created_date },
    ...(Array.isArray(t.thread) ? t.thread : t.admin_reply ? [{ from: "ev", by: "Everything Valuable", text: t.admin_reply, at: t.replied_at || t.updated_date }] : []),
  ];
  const [st, tone] = STATUS[t.status] || STATUS.open;
  return (
    <article className="space-y-4 rounded-xl border border-border bg-white p-5">
      <header className="space-y-1">
        <div className="flex flex-wrap items-center gap-2"><Pill tone={tone}>{st}</Pill><Pill>{CATEGORY[t.category] || "Other"}</Pill>{t.priority && t.priority !== "medium" && <Pill tone={PRIORITY[t.priority]?.[1]}>{PRIORITY[t.priority]?.[0]}</Pill>}</div>
        <h2 className="text-lg font-semibold text-neutral-950">{t.subject}</h2>
        <p className="text-sm text-muted-foreground">{t.user_name ? `${t.user_name} · ` : ""}{t.user_email || "no email"} · #{String(t.id).slice(-6).toUpperCase()} · {dayTime(t.created_date)}</p>
        {t.related_item_id && <p className="text-sm"><Link to={`/item/${t.related_item_id}`} target="_blank" className={linkClass}>Open the item it's about</Link></p>}
      </header>

      <ol className="space-y-3">
        {thread.map((m, i) => (
          <li key={i} className={`rounded-lg p-3 text-sm ${m.from === "ev" ? "ml-6 bg-neutral-900 text-white" : m.from === "note" ? "border border-dashed border-amber-300 bg-amber-50" : "mr-6 bg-neutral-100"}`}>
            <p className={`mb-1 text-xs ${m.from === "ev" ? "text-neutral-300" : "text-muted-foreground"}`}>
              {m.from === "note" ? "Private note" : m.from === "ev" ? "Our reply" : "From them"} · {m.by} · {dayTime(m.at)}{m.from === "ev" && m.emailed === false ? " · email not sent" : ""}
            </p>
            <p className="whitespace-pre-wrap">{m.text}</p>
          </li>
        ))}
      </ol>

      <div className="space-y-2">
        <label htmlFor="reply" className="text-sm font-medium">Reply by email</label>
        <textarea id="reply" rows={5} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={`Write to ${t.user_email || "them"}. It goes out from Everything Valuable, and their answer comes back to info@.`}
          className="w-full rounded-lg border border-border p-2 text-sm" />
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnDark} disabled={!reply.trim() || !!busy} onClick={() => save("reply", { reply })}>{busy === "reply" ? "Sending…" : "Send reply"}</button>
          <button type="button" className={btnLine} disabled={!reply.trim() || !!busy} onClick={() => save("reply", { reply, status: "resolved" })}>Send and mark resolved</button>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3 border-t border-border pt-4">
        <label className="text-sm">Status{" "}
          <select value={t.status} disabled={!!busy} onChange={(e) => save("status", { status: e.target.value })} className="ml-1 h-9 rounded-lg border border-border bg-white px-2">
            {Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label className="text-sm">Priority{" "}
          <select value={t.priority || "medium"} disabled={!!busy} onChange={(e) => save("priority", { priority: e.target.value })} className="ml-1 h-9 rounded-lg border border-border bg-white px-2">
            {Object.entries(PRIORITY).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
      </div>
      <div className="flex gap-2">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Private note (only admins see it)" className="h-9 flex-1 rounded-lg border border-border px-3 text-sm" />
        <button type="button" className={btnLine} disabled={!note.trim() || !!busy} onClick={() => save("note", { note })}>Add note</button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </article>
  );
}

export default function TicketDesk({ disputes = false }) {
  const { data: all = [], isLoading } = useAll("SupportTicket");
  const queryClient = useQueryClient();
  const isTest = useTestInbox();
  const [filter, setFilter] = useState("open");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState(null);
  const mine = useMemo(() => all.filter((t) => (disputes ? t.category === "dispute" : t.category !== "dispute")), [all, disputes]);
  const rows = mine.filter((t) => (filter === "open" ? OPEN.includes(t.status) : filter === "done" ? !OPEN.includes(t.status) : true))
    .filter((t) => matches(q, t.subject, t.user_email, t.user_name, t.description));
  const current = mine.find((t) => t.id === openId) || rows[0];
  const refresh = () => { queryClient.invalidateQueries({ queryKey: ["admin-all", "SupportTicket"] }); queryClient.invalidateQueries({ queryKey: ["admin-badge-counts"] }); };

  return (
    <div className="space-y-4">
      <Toolbar search={q} onSearch={setQ} placeholder="Search subject, email or message"
        filters={[["open", "Open", mine.filter((t) => OPEN.includes(t.status)).length], ["done", "Resolved and closed", mine.filter((t) => !OPEN.includes(t.status)).length], ["all", "All", mine.length]]}
        filter={filter} onFilter={setFilter} />
      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : !rows.length ? (
        <p className="rounded-xl border border-dashed border-border bg-white p-8 text-center text-sm text-muted-foreground">
          {disputes ? "No disputes. A dispute is a support message filed under the Dispute category." : "No tickets here."}
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
          <ul className="space-y-2">
            {rows.map((t) => {
              const [st, tone] = STATUS[t.status] || STATUS.open;
              return (
                <li key={t.id}>
                  <button type="button" onClick={() => setOpenId(t.id)} className={`w-full rounded-lg border p-3 text-left ${current?.id === t.id ? "border-neutral-900 bg-white" : "border-border bg-white hover:bg-neutral-50"}`}>
                    <div className="flex items-center justify-between gap-2"><Pill tone={tone}>{st}</Pill><span className="text-xs text-muted-foreground">{ago(t.updated_date || t.created_date)}</span></div>
                    <p className="mt-1.5 truncate font-medium">{t.subject}</p>
                    <p className="truncate text-xs text-muted-foreground">{CATEGORY[t.category] || "Other"} · {t.user_email}{isTest(t.user_email) ? " · test" : ""}</p>
                  </button>
                </li>
              );
            })}
          </ul>
          {current && <Ticket key={current.id + (current.updated_date || "")} t={current} onSaved={refresh} />}
        </div>
      )}
    </div>
  );
}
