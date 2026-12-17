import React, { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { thumb } from "@/lib/utils";
import { gridKeyDown, selectOnFocus } from "@/lib/gridNav";

// Spreadsheet-style price editing for many lots at once.
// Tab moves across a row, Enter or ↓ moves down a column. Nothing is saved until "Save".
const EDITABLE = ["draft", "scheduled", "first_bids"];
const COLS = [
  ["opening_bid", "Opening bid"],
  ["prisometer_start_price", "PRI$OMETER price"],
  ["reserve_price", "Reserve"],
];
const toNum = (v) => Number(String(v ?? "").replace(/[^0-9.]/g, "")) || 0;
const money = (n) => (n ? "$" + Number(n).toLocaleString("en-US") : "—");

function problemOf(v) {
  const open = toNum(v.opening_bid), price = toNum(v.prisometer_start_price), reserve = toNum(v.reserve_price);
  if (!open) return "Needs an opening bid";
  if (!price) return "Needs a PRI$OMETER price";
  if (!reserve) return "Needs a reserve";
  if (reserve > price) return "Reserve is above the PRI$OMETER price";
  if (open > reserve) return "Opening bid is above the reserve";
  if (open >= price) return "PRI$OMETER price must be above the opening bid";
  return null;
}

export default function PriceEditor({ items, onClose }) {
  const queryClient = useQueryClient();
  const [edits, setEdits] = useState({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);
  // The ids picked when "only lots that need attention" was ticked. Fixed while typing, so a row
  // doesn't vanish the moment its numbers become valid.
  const [issueIds, setIssueIds] = useState(null);

  const rows = useMemo(() => [...items].sort((a, b) => (parseInt(a.lot_number, 10) || 1e9) - (parseInt(b.lot_number, 10) || 1e9)), [items]);
  const valueOf = (item) => ({
    opening_bid: edits[item.id]?.opening_bid ?? (item.opening_bid || ""),
    prisometer_start_price: edits[item.id]?.prisometer_start_price ?? (item.prisometer_start_price || ""),
    reserve_price: edits[item.id]?.reserve_price ?? (item.reserve_price || ""),
  });
  const changed = Object.keys(edits).filter((id) => {
    const item = rows.find((r) => r.id === id);
    if (!item) return false;
    const v = valueOf(item);
    return COLS.some(([k]) => toNum(v[k]) !== toNum(item[k]));
  });
  const issues = rows.filter((i) => EDITABLE.includes(i.status) && problemOf(valueOf(i)));
  const shown = issueIds ? rows.filter((i) => issueIds.includes(i.id)) : rows;
  const toggleIssues = (on) => setIssueIds(on ? issues.map((i) => i.id) : null);

  const set = (id, k, v) => { setSaved(null); setEdits((e) => ({ ...e, [id]: { ...e[id], [k]: v.replace(/[^0-9.]/g, "") } })); };

  const save = async () => {
    setSaving(true);
    let ok = 0, skipped = 0;
    for (const id of changed) {
      const item = rows.find((r) => r.id === id);
      const v = valueOf(item);
      if (problemOf(v)) { skipped++; continue; }
      const patch = {};
      for (const [k] of COLS) if (toNum(v[k]) !== toNum(item[k])) patch[k] = toNum(v[k]);
      // Before Make It Mine opens, the price buyers see is the PRI$OMETER price
      if (patch.prisometer_start_price) patch.current_price = patch.prisometer_start_price;
      await base44.entities.Item.update(id, patch);
      ok++;
    }
    await queryClient.invalidateQueries({ queryKey: ["seller-items"] });
    queryClient.invalidateQueries({ queryKey: ["items-browse"] });
    setEdits((e) => Object.fromEntries(Object.entries(e).filter(([id]) => !changed.includes(id) || problemOf(valueOf(rows.find((r) => r.id === id))))));
    setSaved({ ok, skipped });
    setSaving(false);
  };

  return (
    <div className="border border-border bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-border">
        <div>
          <p className="font-semibold">Edit prices</p>
          <p className="text-xs text-muted-foreground">Type like a spreadsheet: Tab moves across, Enter moves down. Prices lock once Make It Mine opens.</p>
        </div>
        <div className="flex items-center gap-3">
          {(issues.length > 0 || issueIds) && (
            <label className="flex items-center gap-1.5 text-xs">
              <input type="checkbox" checked={!!issueIds} onChange={(e) => toggleIssues(e.target.checked)} />
              Only lots that need attention ({issues.length})
            </label>
          )}
          {saved && <span className="text-xs text-emerald-700 flex items-center gap-1"><Check className="w-3.5 h-3.5" /> Saved {saved.ok}{saved.skipped ? `, ${saved.skipped} need fixing first` : ""}</span>}
          <Button size="sm" onClick={save} disabled={saving || !changed.length}>{saving ? "Saving…" : `Save${changed.length ? ` ${changed.length}` : ""}`}</Button>
          <Button size="sm" variant="outline" onClick={onClose}>Done</Button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[860px]" data-grid>
          <div className="grid grid-cols-[56px_44px_minmax(0,1fr)_130px_110px_120px_110px] gap-3 px-5 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-border bg-neutral-50">
            <span>Lot</span><span /><span>Title</span><span>Your estimate</span>
            {COLS.map(([, label]) => <span key={label} className="text-right">{label}</span>)}
          </div>
          {shown.map((item) => {
            const v = valueOf(item);
            const editable = EDITABLE.includes(item.status);
            const issue = editable ? problemOf(v) : null;
            const dirty = changed.includes(item.id);
            const hasBids = (item.bid_count || 0) > 0;
            return (
              <div key={item.id} className={`grid grid-cols-[56px_44px_minmax(0,1fr)_130px_110px_120px_110px] gap-3 items-center px-5 py-2 border-b border-border/70 ${dirty ? "bg-amber-50/40" : ""}`}>
                <span className="text-xs text-muted-foreground tabular-nums">{item.lot_number ? `#${item.lot_number}` : "—"}</span>
                <div className="w-11 h-11 bg-neutral-50 flex items-center justify-center overflow-hidden">
                  {item.images?.[0] && <img src={thumb(item.images[0], 120)} alt="" loading="lazy" className="max-w-full max-h-full object-contain" />}
                </div>
                <div className="min-w-0">
                  <p className="text-sm truncate" title={item.title}>{item.title}</p>
                  {issue ? <p className="text-[11px] text-amber-700">{issue}</p>
                    : !editable ? <p className="text-[11px] text-muted-foreground flex items-center gap-1"><Lock className="w-3 h-3" /> Locked in this phase</p>
                    : null}
                </div>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {item.estimated_low ? `${money(item.estimated_low)}${item.estimated_high ? `–${money(item.estimated_high).slice(1)}` : ""}` : "—"}
                </span>
                {COLS.map(([k, label]) => {
                  const locked = !editable || (k === "opening_bid" && hasBids);
                  return (
                    <input
                      key={k}
                      data-col={k}
                      aria-label={`${label} for ${item.title}`}
                      inputMode="numeric"
                      disabled={locked}
                      value={v[k]}
                      onChange={(e) => set(item.id, k, e.target.value)}
                      onKeyDown={gridKeyDown}
                      onFocus={selectOnFocus}
                      placeholder="$"
                      className={`h-9 w-full border px-2 text-sm text-right tabular-nums bg-white focus:outline-none focus:ring-1 focus:ring-neutral-900 disabled:bg-neutral-50 disabled:text-muted-foreground ${issue && !toNum(v[k]) ? "border-amber-400" : "border-input"}`}
                    />
                  );
                })}
              </div>
            );
          })}
          {!shown.length && <p className="px-5 py-8 text-sm text-muted-foreground text-center">Nothing to edit here.</p>}
        </div>
      </div>
    </div>
  );
}
