// The admin pages' shared pieces: data, numbers, tables, filters. One look across every page.
import React from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

// Every record of one kind (admins can read them all), newest first
export function useAll(entity, sort = "-created_date") {
  return useQuery({
    queryKey: ["admin-all", entity],
    queryFn: () => base44.entities[entity].filter({}, sort),
    staleTime: 15000,
  });
}

export const money = (n, cents = true) => `$${Number(n || 0).toLocaleString("en-US", cents ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 })}`;
export const day = (iso) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—");
export const dayTime = (iso) => (iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—");
export const ago = (iso) => {
  if (!iso) return "—";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return day(iso);
};
export const feeFor = (price) => { const fee = Math.round((Number(price || 0) * 0.1 + 30) * 100) / 100; return { fee, credit: Math.round(fee * 50) / 100 }; };

export const STAGE = {
  draft: "Draft", scheduled: "Scheduled", first_bids: "1stBid$ Preview", buy_now: "Make It Mine", prisometer: "PRI$OMETER",
  pending_review: "Offer with seller", sold: "Sold", unsold: "Unsold", declined: "Declined",
};

const TONES = {
  plain: "bg-neutral-100 text-neutral-700",
  good: "bg-green-50 text-green-800",
  warn: "bg-amber-50 text-amber-800",
  bad: "bg-red-50 text-red-700",
  info: "bg-blue-50 text-blue-800",
  test: "bg-amber-100 text-amber-900",
};
export function Pill({ tone = "plain", children }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${TONES[tone] || TONES.plain}`}>{children}</span>;
}

export function Stat({ label, value, note, tone }) {
  return (
    <div className="rounded-xl border border-border bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${tone === "bad" ? "text-red-700" : tone === "warn" ? "text-amber-700" : "text-neutral-950"}`}>{value}</p>
      {note && <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}
export const Stats = ({ children }) => <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{children}</div>;

export function Section({ title, right, children }) {
  return (
    <section className="space-y-3">
      {(title || right) && (
        <div className="flex flex-wrap items-end justify-between gap-2">
          {title && <h2 className="text-base font-semibold text-neutral-950">{title}</h2>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

// Search box and filter pills
export function Toolbar({ search, onSearch, placeholder = "Search", filters, filter, onFilter, right }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {onSearch && (
        <input value={search} onChange={(e) => onSearch(e.target.value)} placeholder={placeholder} aria-label={placeholder}
          className="h-9 min-w-[14rem] flex-1 rounded-lg border border-border bg-white px-3 text-sm" />
      )}
      {filters && (
        <div className="flex flex-wrap gap-1.5" role="tablist">
          {filters.map(([k, label, count]) => (
            <button key={k} type="button" role="tab" aria-selected={filter === k} onClick={() => onFilter(k)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm ${filter === k ? "border-neutral-900 bg-neutral-900 text-white" : "border-border bg-white"}`}>
              {label}{count != null && <span className="opacity-60">{count}</span>}
            </button>
          ))}
        </div>
      )}
      {right}
    </div>
  );
}

// A plain table. columns: [{ key, label, render(row), align, className }]
export function Table({ columns, rows, empty = "Nothing here yet.", onRow, limit = 200 }) {
  if (!rows?.length) return <p className="rounded-xl border border-dashed border-border bg-white p-8 text-center text-sm text-muted-foreground">{empty}</p>;
  const shown = rows.slice(0, limit);
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-white">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-neutral-50 text-left text-xs uppercase tracking-wider text-muted-foreground">
            {columns.map((c) => <th key={c.key} scope="col" className={`px-4 py-2.5 font-medium ${c.align === "right" ? "text-right" : ""}`}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {shown.map((r, i) => (
            <tr key={r.id || i} onClick={onRow ? () => onRow(r) : undefined} className={`border-b border-neutral-100 last:border-0 ${onRow ? "cursor-pointer hover:bg-neutral-50" : ""}`}>
              {columns.map((c) => <td key={c.key} className={`px-4 py-2.5 align-top ${c.align === "right" ? "text-right tabular-nums" : ""} ${c.className || ""}`}>{c.render ? c.render(r) : r[c.key] ?? "—"}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > limit && <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">Showing {limit} of {rows.length}. Search to narrow it down.</p>}
    </div>
  );
}

export const matches = (q, ...fields) => !q || fields.some((f) => String(f || "").toLowerCase().includes(q.trim().toLowerCase()));

// The test inbox, to tag test accounts (Admin › Settings › Test accounts)
export function useTestInbox() {
  const { data } = useQuery({
    queryKey: ["admin-test-inbox"],
    queryFn: () => import("@/api/evClient").then(({ ev }) => ev.request("GET", "/admin/test-inbox")).then((r) => r.inbox || null),
    staleTime: 60000,
  });
  return (email) => {
    if (!data || !email) return false;
    const [local, domain] = data.split("@");
    const e = String(email).toLowerCase();
    return e.endsWith("@" + domain) && e.startsWith(local + "+");
  };
}

export const linkClass = "text-neutral-900 underline underline-offset-2 hover:text-black";
export const btn = "inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium disabled:opacity-50";
export const btnDark = `${btn} bg-neutral-900 text-white hover:bg-black`;
export const btnLine = `${btn} border border-border bg-white hover:bg-neutral-50`;
export const btnRed = `${btn} border border-red-300 bg-white text-red-700 hover:bg-red-50`;
