// Admin › Listings: every lot on the site, by stage, with the numbers that matter and a way to take one down.
import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ev } from "@/api/evClient";
import { Pill, Stat, Stats, Table, Toolbar, useAll, money, day, dayTime, matches, STAGE, btnRed, linkClass, useTestInbox } from "./kit";

const LIVE = ["first_bids", "buy_now", "prisometer"];
const GROUPS = [
  ["live", "Live", (i) => LIVE.includes(i.status)],
  ["offer", "Offer with seller", (i) => i.status === "pending_review"],
  ["coming", "Scheduled and drafts", (i) => ["scheduled", "draft"].includes(i.status)],
  ["sold", "Sold", (i) => i.status === "sold"],
  ["ended", "Unsold and withdrawn", (i) => ["unsold", "declined", "withdrawn"].includes(i.status)],
  ["all", "All", () => true],
];

const ends = (i) => i.status === "first_bids" ? i.first_bids_end : i.status === "buy_now" ? i.phase_2_end : null;

function TakeDown({ item, onDone }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!["scheduled", "draft", "pending_review", ...LIVE].includes(item.status)) return null;
  if (!open) return <button type="button" className={btnRed} onClick={(e) => { e.stopPropagation(); setOpen(true); }}>Take down</button>;
  const go = async () => {
    setBusy(true); setError("");
    try { await ev.request("POST", "/admin/take-down", { id: item.id, reason }); onDone(); }
    catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <div className="mt-2 space-y-2 rounded-lg border border-red-200 bg-red-50 p-3" onClick={(e) => e.stopPropagation()}>
      <p className="text-sm">The item comes off the site, {item.bid_count ? `its ${item.bid_count} bid${item.bid_count === 1 ? " is" : "s are"} cancelled, ` : ""}and the seller{item.bid_count ? " and bidders are" : " is"} emailed. This can't be undone.</p>
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (the seller sees it)" className="h-9 w-full rounded-lg border border-border bg-white px-3 text-sm" autoFocus />
      <div className="flex gap-2">
        <button type="button" className={btnRed} disabled={busy || !reason.trim()} onClick={go}>{busy ? "Taking down…" : "Take it down"}</button>
        <button type="button" className="text-sm underline" onClick={() => setOpen(false)}>Cancel</button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}

export default function Listings() {
  const { data: items = [], isLoading } = useAll("Item");
  const queryClient = useQueryClient();
  const isTest = useTestInbox();
  const [group, setGroup] = useState("live");
  const [q, setQ] = useState("");
  const [seller, setSeller] = useState("");
  const sellers = useMemo(() => [...new Set(items.map((i) => i.seller_email).filter(Boolean))].sort(), [items]);
  const test = (i) => i.is_test || isTest(i.seller_email);
  const pick = GROUPS.find(([k]) => k === group)[2];
  const rows = items.filter(pick).filter((i) => !seller || i.seller_email === seller)
    .filter((i) => matches(q, i.title, i.ev_id, i.seller_email, i.maker));
  const real = items.filter((i) => !test(i));
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-all", "Item"] });

  return (
    <div className="space-y-6">
      <Stats>
        <Stat label="Live now" value={real.filter((i) => LIVE.includes(i.status)).length} note={`${real.filter((i) => i.status === "first_bids").length} in preview · ${real.filter((i) => i.status === "prisometer").length} on the PRI$OMETER`} />
        <Stat label="Offers with sellers" value={real.filter((i) => i.status === "pending_review").length} tone={real.some((i) => i.status === "pending_review") ? "warn" : undefined} />
        <Stat label="Sold" value={real.filter((i) => i.status === "sold").length} note={money(real.filter((i) => i.status === "sold").reduce((t, i) => t + Number(i.sold_price || 0), 0), false)} />
        <Stat label="Scheduled and drafts" value={real.filter((i) => ["scheduled", "draft"].includes(i.status)).length} />
      </Stats>
      <p className="text-xs text-muted-foreground">Numbers above leave out test items.</p>
      <Toolbar search={q} onSearch={setQ} placeholder="Search title, item number, maker or seller"
        filters={GROUPS.map(([k, l, f]) => [k, l, items.filter(f).length])} filter={group} onFilter={setGroup}
        right={<select value={seller} onChange={(e) => setSeller(e.target.value)} aria-label="Seller" className="h-9 rounded-lg border border-border bg-white px-2 text-sm">
          <option value="">All sellers</option>{sellers.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>} />
      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : (
        <Table rows={rows} empty="No items here." columns={[
          { key: "lot", label: "Item", render: (i) => (
            <div className="flex gap-3">
              {i.images?.[0] ? <img src={i.images[0]} alt="" className="h-14 w-14 shrink-0 rounded object-cover" /> : <div className="h-14 w-14 shrink-0 rounded bg-neutral-100" />}
              <div className="min-w-0">
                <Link to={`/item/${i.id}`} target="_blank" className={`${linkClass} line-clamp-2 font-medium`}>{i.title}</Link>
                <p className="text-xs text-muted-foreground">{i.ev_id || "—"} · {i.seller_email}{test(i) ? " · test" : ""}</p>
                <TakeDown item={i} onDone={refresh} />
              </div>
            </div>
          ) },
          { key: "stage", label: "Stage", render: (i) => <Pill tone={i.status === "sold" ? "good" : i.status === "withdrawn" ? "bad" : LIVE.includes(i.status) ? "info" : i.status === "pending_review" ? "warn" : "plain"}>{STAGE[i.status] || (i.status === "withdrawn" ? "Withdrawn" : i.status)}</Pill> },
          { key: "prices", label: "Opening / reserve / PRI$OMETER", render: (i) => <span className="tabular-nums">{money(i.opening_bid, false)} / {money(i.reserve_price, false)} / {money(i.prisometer_start_price, false)}</span> },
          { key: "bid", label: "High bid", align: "right", render: (i) => i.status === "sold" ? <span className="font-medium">{money(i.sold_price, false)} sold</span> : i.highest_bid ? `${money(i.highest_bid, false)} (${i.bid_count || 0})` : "—" },
          { key: "when", label: "Ends / ended", render: (i) => i.status === "sold" ? day(i.sold_at || i.updated_date) : i.status === "withdrawn" ? day(i.withdrawn_at) : ends(i) ? dayTime(ends(i)) : i.status === "scheduled" ? `Starts ${dayTime(i.first_bids_start || i.scheduled_start)}` : "—" },
        ]} />
      )}
    </div>
  );
}
