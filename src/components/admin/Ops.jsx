// Admin Overview, Marketplace Health, Activity Log and Risk Flags. Everything here is worked out from the records themselves.
import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ev } from "@/api/evClient";
import { Pill, Stat, Stats, Table, Toolbar, Section, useAll, money, ago, dayTime, useTestInbox, linkClass, STAGE } from "./kit";

const H = 3600000;
const LIVE = ["first_bids", "buy_now", "prisometer"];
const t = (iso) => (iso ? new Date(iso).getTime() : 0);

function useData() {
  const items = useAll("Item").data || [];
  const bids = useAll("Bid").data || [];
  const users = useAll("User").data || [];
  const tickets = useAll("SupportTicket").data || [];
  const apps = useAll("SellerApplication").data || [];
  const fees = useAll("FeeCharge").data || [];
  const invoices = useAll("Invoice").data || [];
  const logs = useAll("AdminLog").data || [];
  const changes = useAll("LotUpdate").data || [];
  const isTest = useTestInbox();
  return { items, bids, users, tickets, apps, fees, invoices, logs, changes, isTest };
}

// ---------- Risk flags: things that need a person to look at them ----------
export function useFlags() {
  const d = useData();
  return useMemo(() => {
    const { items, bids, users, tickets, fees, invoices, isTest } = d;
    const now = Date.now();
    const out = [];
    const add = (level, kind, title, detail, link, who, at) => out.push({ id: `${kind}-${out.length}`, level, kind, title, detail, link, who, at, test: isTest(who) });
    const joined = Object.fromEntries(users.map((u) => [String(u.email).toLowerCase(), t(u.created_date)]));

    for (const f of fees.filter((x) => x.status === "failed"))
      add("high", "Declined card", `Service fee declined: ${f.item_title || f.item_id}`, `${money(f.amount)} · update needed${f.due_by ? ` by ${dayTime(f.due_by)}` : ""}`, `/item/${f.item_id}`, f.buyer_email, f.created_date);
    for (const tk of tickets.filter((x) => x.category === "dispute" && ["open", "in_progress", "waiting_on_user"].includes(x.status)))
      add("high", "Dispute", tk.subject, `${tk.user_email} · opened ${ago(tk.created_date)}`, "/admin/disputes", tk.user_email, tk.created_date);
    for (const i of invoices.filter((x) => x.status === "sent" && x.due_date && now - t(x.due_date) > 7 * 24 * H))
      add("medium", "Overdue invoice", `Invoice ${i.number} is over a week past due`, `${money(i.total_amount)} · ${i.buyer_email} owes ${i.seller_email}`, "/admin/invoices", i.buyer_email, i.due_date);
    for (const i of invoices.filter((x) => x.status === "payment_reported" && now - t(x.buyer_reported_paid_at || x.updated_date) > 5 * 24 * H))
      add("medium", "Payment not confirmed", `Buyer says invoice ${i.number} is paid; the seller hasn't confirmed`, `${money(i.total_amount)} · reported ${ago(i.buyer_reported_paid_at || i.updated_date)}`, "/admin/invoices", i.seller_email, i.buyer_reported_paid_at);
    const invoiced = new Set(invoices.filter((x) => x.status !== "draft" && x.status !== "cancelled").flatMap((x) => (x.items || []).map((l) => l.item_id)));
    for (const i of items.filter((x) => x.status === "sold" && !invoiced.has(x.id) && now - t(x.sold_at || x.updated_date) > 3 * 24 * H))
      add("medium", "Not invoiced", `Sold ${ago(i.sold_at || i.updated_date)}, no invoice sent: ${i.title}`, `${money(i.sold_price, false)} · ${i.seller_email}`, `/item/${i.id}`, i.seller_email, i.sold_at);
    for (const i of items.filter((x) => x.status === "pending_review" && x.pending_offer_due_by && now - t(x.pending_offer_due_by) > 15 * 60000))
      add("medium", "Offer waiting", `Offer on "${i.title}" is past its 48 hours and hasn't ended`, `${money(i.pending_offer_amount, false)} · ${i.seller_email}`, `/item/${i.id}`, i.seller_email, i.updated_date);
    for (const i of items.filter((x) => (x.status === "first_bids" && x.first_bids_end && now - t(x.first_bids_end) > 15 * 60000) || (x.status === "buy_now" && x.phase_2_end && now - t(x.phase_2_end) > 15 * 60000)))
      add("medium", "Stuck item", `"${i.title}" is past its end time but still live`, "The sale clock moves it on at the next site visit. If this stays, tell your developer.", `/item/${i.id}`, i.seller_email, i.first_bids_end || i.phase_2_end);
    const retracts = {};
    for (const b of bids.filter((x) => x.status === "retracted")) (retracts[b.bidder_email] ||= []).push(b);
    for (const [email, list] of Object.entries(retracts)) if (list.length >= 2)
      add("low", "Bid withdrawals", `${email} has withdrawn ${list.length} bids`, "Allowed after a description change, but worth a look if it keeps happening.", "/admin/users", email, list[0].updated_date);
    const flagged = new Set();
    for (const b of bids) {
      const e = String(b.bidder_email || "").toLowerCase();
      if (flagged.has(e) || Number(b.amount) < 5000 || !joined[e] || t(b.created_date) - joined[e] > 48 * H) continue;
      flagged.add(e);
      add("low", "New account, big bid", `${b.bidder_email} bid ${money(b.amount, false)} within two days of joining`, "Usually fine. Check the card and contact details if anything else looks off.", "/admin/users", b.bidder_email, b.created_date);
    }
    for (const u of users.filter((x) => x.account_status === "suspended"))
      add("low", "Suspended", `${u.email} is suspended`, "They can't sign in until an admin reactivates them.", "/admin/users", u.email, u.updated_date);
    const order = { high: 0, medium: 1, low: 2 };
    return out.sort((a, b) => order[a.level] - order[b.level] || t(b.at) - t(a.at));
  }, [d]);
}

const LEVEL = { high: ["Act now", "bad"], medium: ["Look soon", "warn"], low: ["Keep an eye on", "plain"] };

function FlagList({ flags, limit }) {
  if (!flags.length) return <p className="rounded-xl border border-dashed border-border bg-white p-6 text-center text-sm text-muted-foreground">Nothing needs attention.</p>;
  return (
    <ul className="divide-y divide-neutral-100 rounded-xl border border-border bg-white">
      {flags.slice(0, limit || flags.length).map((f) => (
        <li key={f.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><Pill tone={LEVEL[f.level][1]}>{LEVEL[f.level][0]}</Pill><span className="text-xs text-muted-foreground">{f.kind}{f.test ? " · test" : ""}</span></div>
            <p className="mt-1 text-sm font-medium">{f.title}</p>
            <p className="text-xs text-muted-foreground">{f.detail}</p>
          </div>
          {f.link && <Link to={f.link} target={f.link.startsWith("/item") ? "_blank" : undefined} className={`${linkClass} shrink-0 text-sm`}>Open</Link>}
        </li>
      ))}
    </ul>
  );
}

export function RiskFlags() {
  const flags = useFlags();
  const [filter, setFilter] = useState("all");
  const [showTest, setShowTest] = useState(false);
  const mine = flags.filter((f) => showTest || !f.test);
  const rows = mine.filter((f) => filter === "all" || f.level === filter);
  return (
    <div className="space-y-4">
      <Toolbar filters={[["all", "All", mine.length], ["high", "Act now", mine.filter((f) => f.level === "high").length], ["medium", "Look soon", mine.filter((f) => f.level === "medium").length], ["low", "Keep an eye on", mine.filter((f) => f.level === "low").length]]}
        filter={filter} onFilter={setFilter}
        right={<label className="inline-flex items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" checked={showTest} onChange={(e) => setShowTest(e.target.checked)} /> Include test accounts</label>} />
      <FlagList flags={rows} />
      <p className="text-xs text-muted-foreground">Flags appear by themselves when a card is declined, an invoice is a week overdue, a sold item goes three days without an invoice, an offer outlives its 48 hours, a dispute is open, and so on. They clear when the cause is fixed.</p>
    </div>
  );
}

// ---------- Activity: what happened, newest first ----------
export function useFeed() {
  const d = useData();
  return useMemo(() => {
    const { items, bids, users, tickets, apps, logs, changes, isTest } = d;
    const out = [];
    const add = (kind, at, text, who, link) => at && out.push({ id: `${kind}-${out.length}`, kind, at, text, who, link, test: isTest(who) });
    const title = Object.fromEntries(items.map((i) => [i.id, i.title]));
    for (const u of users) add("Accounts", u.created_date, `${u.full_name || u.email} made an account`, u.email, "/admin/users");
    for (const a of apps) add("Sellers", a.created_date, `${a.business_name || a.full_name || a.email || a.user_email} applied to sell`, a.email || a.user_email, "/admin/sellers");
    for (const b of bids) add("Bids", b.created_date, `${b.bidder_email} bid ${money(b.amount, false)} on "${title[b.item_id] || "an item"}"${b.status === "retracted" ? " (later withdrawn)" : ""}`, b.bidder_email, `/item/${b.item_id}`);
    for (const i of items) {
      if (i.status === "sold") add("Sales", i.sold_at || i.updated_date, `"${i.title}" sold for ${money(i.sold_price, false)} to ${i.sold_to_email}`, i.seller_email, `/item/${i.id}`);
      add("Items", i.created_date, `${i.seller_email} added "${i.title}"`, i.seller_email, `/item/${i.id}`);
    }
    for (const c of changes) add("Items", c.created_date, `The description of "${title[c.item_id] || "an item"}" changed`, c.seller_email, `/item/${c.item_id}`);
    for (const tk of tickets) add("Support", tk.created_date, `${tk.user_email} wrote to support: ${tk.subject}`, tk.user_email, tk.category === "dispute" ? "/admin/disputes" : "/admin/support");
    const ACTION = { role_changed: "changed the role of", account_suspended: "suspended", account_restored: "reactivated", note_added: "added a note to", listing_removed: "took down an item of", seller_approved: "approved", seller_rejected: "turned down" };
    for (const l of logs) add("Admin", l.created_date, `${l.admin_email} ${ACTION[l.action_type] || String(l.action_type || "acted on").replace(/_/g, " ")} ${l.affected_user_email || ""}${l.reason ? ` · "${l.reason}"` : ""}`, l.affected_user_email, l.target_item_id ? `/item/${l.target_item_id}` : "/admin/users");
    return out.sort((a, b) => t(b.at) - t(a.at));
  }, [d]);
}

const KINDS = ["Admin", "Sales", "Bids", "Items", "Accounts", "Sellers", "Support"];

export function ActivityLog() {
  const feed = useFeed();
  const [kind, setKind] = useState("all");
  const [showTest, setShowTest] = useState(false);
  const mine = feed.filter((f) => showTest || !f.test);
  const rows = mine.filter((f) => kind === "all" || f.kind === kind);
  return (
    <div className="space-y-4">
      <Toolbar filters={[["all", "Everything", mine.length], ...KINDS.map((k) => [k, k === "Admin" ? "Admin actions" : k, mine.filter((f) => f.kind === k).length])]} filter={kind} onFilter={setKind}
        right={<label className="inline-flex items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" checked={showTest} onChange={(e) => setShowTest(e.target.checked)} /> Include test accounts</label>} />
      <Table rows={rows} limit={300} empty="Nothing yet." columns={[
        { key: "at", label: "When", render: (f) => <span className="whitespace-nowrap text-muted-foreground">{ago(f.at)}</span> },
        { key: "kind", label: "", render: (f) => <Pill tone={f.kind === "Admin" ? "info" : f.kind === "Sales" ? "good" : "plain"}>{f.kind}</Pill> },
        { key: "text", label: "What happened", render: (f) => f.link ? <Link to={f.link} target={f.link.startsWith("/item") ? "_blank" : undefined} className="hover:underline">{f.text}</Link> : f.text },
      ]} />
    </div>
  );
}

// ---------- Marketplace health ----------
function useHealth() {
  return useQuery({ queryKey: ["admin-health"], queryFn: () => ev.request("GET", "/admin/health"), refetchInterval: 60000 });
}

export function Health() {
  const d = useData();
  const { data: h } = useHealth();
  const flags = useFlags();
  const now = Date.now();
  const real = d.items.filter((i) => !i.is_test && !d.isTest(i.seller_email));
  const live = real.filter((i) => LIVE.includes(i.status));
  const ended = real.filter((i) => ["sold", "unsold", "declined"].includes(i.status));
  const sold = ended.filter((i) => i.status === "sold");
  const realBids = d.bids.filter((b) => !d.isTest(b.bidder_email) && b.status !== "retracted");
  const in7 = (iso) => now - t(iso) < 7 * 24 * H;
  const endingSoon = live.filter((i) => { const e = t(i.status === "first_bids" ? i.first_bids_end : i.phase_2_end); return e > now && e - now < 24 * H; });
  const tickAgo = h?.last_tick ? Math.round((now - h.last_tick) / 60000) : null;
  const mail = h?.email_24h;
  return (
    <div className="space-y-8">
      <Section title="The site">
        <Stats>
          <Stat label="Sale clock last ran" value={tickAgo == null ? "—" : tickAgo < 1 ? "Just now" : `${tickAgo} min ago`} tone={tickAgo > 60 ? "warn" : undefined} note="It runs when someone visits the site" />
          <Stat label="Email" value={h ? (h.mailer_connected ? "Connected" : "Not connected") : "—"} tone={h && !h.mailer_connected ? "bad" : undefined} note={mail ? `${mail.sent} sent in 24 h${mail.failed ? ` · ${mail.failed} failed` : ""}` : ""} />
          <Stat label="Open support" value={d.tickets.filter((x) => ["open", "in_progress"].includes(x.status)).length} />
          <Stat label="Risk flags" value={flags.filter((f) => !f.test && f.level !== "low").length} note="Act now and look soon" />
        </Stats>
        {mail?.failed > 0 && (
          <div className="rounded-xl border border-red-200 bg-white p-4 text-sm">
            <p className="font-medium text-red-700">Emails that didn't send in the last 24 hours</p>
            <ul className="mt-2 space-y-1">{h.email_errors.map((e, i) => <li key={i}>{e.to} · {e.subject} · <span className="text-muted-foreground">{e.error}</span></li>)}</ul>
          </div>
        )}
      </Section>
      <Section title="The market (test items left out)">
        <Stats>
          <Stat label="Live items" value={live.length} note={`${endingSoon.length} ending in the next 24 h`} />
          <Stat label="Sell-through" value={ended.length ? `${Math.round((sold.length / ended.length) * 100)}%` : "—"} note={`${sold.length} sold of ${ended.length} ended`} />
          <Stat label="Bids per live item" value={live.length ? (live.reduce((s, i) => s + Number(i.bid_count || 0), 0) / live.length).toFixed(1) : "—"} />
          <Stat label="Average sale" value={sold.length ? money(sold.reduce((s, i) => s + Number(i.sold_price || 0), 0) / sold.length, false) : "—"} />
        </Stats>
        <Stats>
          <Stat label="New accounts, 7 days" value={d.users.filter((u) => in7(u.created_date) && !d.isTest(u.email)).length} />
          <Stat label="New items, 7 days" value={real.filter((i) => in7(i.created_date)).length} />
          <Stat label="Bids, 7 days" value={realBids.filter((b) => in7(b.created_date)).length} />
          <Stat label="Sales, 7 days" value={sold.filter((i) => in7(i.sold_at || i.updated_date)).length} />
        </Stats>
      </Section>
      <Section title="Ending in the next 24 hours">
        <Table rows={endingSoon.sort((a, b) => t(a.first_bids_end || a.phase_2_end) - t(b.first_bids_end || b.phase_2_end))} empty="Nothing ends in the next 24 hours." columns={[
          { key: "lot", label: "Item", render: (i) => <Link to={`/item/${i.id}`} target="_blank" className={linkClass}>{i.title}</Link> },
          { key: "stage", label: "Stage", render: (i) => STAGE[i.status] },
          { key: "bid", label: "High bid", align: "right", render: (i) => i.highest_bid ? `${money(i.highest_bid, false)} (${i.bid_count})` : "No bids" },
          { key: "ends", label: "Ends", render: (i) => dayTime(i.status === "first_bids" ? i.first_bids_end : i.phase_2_end) },
        ]} />
      </Section>
    </div>
  );
}

// ---------- Overview ----------
export function Overview() {
  const d = useData();
  const flags = useFlags().filter((f) => !f.test);
  const feed = useFeed().filter((f) => !f.test);
  const real = d.items.filter((i) => !i.is_test && !d.isTest(i.seller_email));
  const sold = real.filter((i) => i.status === "sold");
  const fees = d.fees.filter((f) => !d.isTest(f.buyer_email));
  const month = new Date().toISOString().slice(0, 7);
  const soldMonth = sold.filter((i) => String(i.sold_at || i.updated_date).startsWith(month));
  const todo = [
    [d.apps.filter((a) => a.application_status === "pending").length, "seller applications waiting", "/admin/sellers"],
    [d.tickets.filter((x) => x.status === "open" && x.category !== "dispute").length, "support messages unanswered", "/admin/support"],
    [d.tickets.filter((x) => x.status === "open" && x.category === "dispute").length, "disputes open", "/admin/disputes"],
    [real.filter((i) => i.status === "pending_review").length, "offers waiting on sellers", "/admin/listings"],
  ].filter(([n]) => n > 0);
  return (
    <div className="space-y-8">
      <Stats>
        <Stat label="Sold this month" value={money(soldMonth.reduce((s, i) => s + Number(i.sold_price || 0), 0), false)} note={`${soldMonth.length} items`} />
        <Stat label="Fees this month" value={money(fees.filter((f) => String(f.created_date).startsWith(month)).reduce((s, f) => s + Number(f.amount || 0), 0))} />
        <Stat label="Live items" value={real.filter((i) => LIVE.includes(i.status)).length} note={`${real.filter((i) => i.status === "first_bids").length} preview · ${real.filter((i) => i.status === "buy_now").length} Make It Mine · ${real.filter((i) => i.status === "prisometer").length} PRI$OMETER`} />
        <Stat label="Accounts" value={d.users.filter((u) => !d.isTest(u.email)).length} note={`${d.users.filter((u) => u.role === "seller" && !d.isTest(u.email)).length} sellers`} />
      </Stats>
      <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-6">
          <Section title="To do">
            {todo.length ? (
              <ul className="divide-y divide-neutral-100 rounded-xl border border-border bg-white">
                {todo.map(([n, label, link]) => (
                  <li key={label}><Link to={link} className="flex items-center justify-between px-4 py-3 text-sm hover:bg-neutral-50"><span><span className="mr-2 font-semibold tabular-nums">{n}</span>{label}</span><span aria-hidden="true">›</span></Link></li>
                ))}
              </ul>
            ) : <p className="rounded-xl border border-dashed border-border bg-white p-6 text-center text-sm text-muted-foreground">Nothing waiting on you.</p>}
          </Section>
          <Section title="Needs attention" right={<Link to="/admin/risk" className={`${linkClass} text-sm`}>All risk flags</Link>}>
            <FlagList flags={flags.filter((f) => f.level !== "low")} limit={6} />
          </Section>
        </div>
        <Section title="Latest" right={<Link to="/admin/activity" className={`${linkClass} text-sm`}>Activity log</Link>}>
          <ul className="divide-y divide-neutral-100 rounded-xl border border-border bg-white">
            {feed.slice(0, 12).map((f) => (
              <li key={f.id} className="px-4 py-2.5 text-sm"><p className="line-clamp-2">{f.text}</p><p className="text-xs text-muted-foreground">{f.kind} · {ago(f.at)}</p></li>
            ))}
            {!feed.length && <li className="px-4 py-6 text-center text-sm text-muted-foreground">Nothing yet.</li>}
          </ul>
        </Section>
      </div>
    </div>
  );
}
