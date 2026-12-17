import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Btn, Field, INPUT, Notice } from "../ui";
import { useConsignors, useProfile } from "../data";
import { HOURS } from "../lib";

// Change timing, move to a sale, or assign a consignor for the selected lots.
const NOT_LIVE = ["draft", "scheduled", "unsold", "declined"];

export default function BulkDialog({ kind, items, sales, onClose, onDone }) {
  const { data: profile } = useProfile();
  const { data: consignors = [] } = useConsignors();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [p1, setP1] = useState(profile?.default_first_bids_hours || 72);
  const [p2, setP2] = useState(profile?.default_phase_2_hours || 72);
  const [p3, setP3] = useState(profile?.default_prisometer_hours || 72);
  const [sale, setSale] = useState(sales[0]?.ref || "__new");
  const [newSale, setNewSale] = useState("");
  const [consignor, setConsignor] = useState(consignors[0]?.id || "");

  const timingTargets = items.filter((i) => NOT_LIVE.includes(i.status) || i.status === "first_bids");
  const run = async () => {
    setBusy(true); setError("");
    try {
      let n = 0;
      if (kind === "timing") {
        for (const i of timingTargets) {
          // A lot already in its preview keeps its preview end; the later phases take the new lengths
          const patch = i.status === "first_bids" ? { phase_2_duration_hours: p2, prisometer_duration_hours: p3 } : { first_bids_duration_hours: p1, phase_2_duration_hours: p2, prisometer_duration_hours: p3 };
          await base44.entities.Item.update(i.id, patch); n++;
        }
        onDone(`New timing on ${n} ${n === 1 ? "lot" : "lots"}.${items.length > n ? ` ${items.length - n} past their preview kept theirs.` : ""}`);
      }
      if (kind === "sale") {
        let ref = null, title = null;
        if (sale === "__single") { ref = null; title = null; }
        else if (sale === "__new") {
          title = newSale.trim();
          if (!title) { setError("Give the sale a name."); setBusy(false); return; }
          ref = `manual:${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60)}-${Date.now().toString(36)}`;
        } else { ref = sale; title = sales.find((s) => s.ref === sale)?.title || null; }
        for (const i of items) { await base44.entities.Item.update(i.id, { sale_ref: ref, sale_title: title }); n++; }
        onDone(ref ? `Moved ${n} to “${title}”.` : `${n} now single listings.`);
      }
      if (kind === "consignor") {
        const c = consignors.find((x) => x.id === consignor);
        const patch = c
          ? { ownership_type: "consignment", consignor_id: c.id, consignor_name: c.name, consignor_email: c.email || null, consignor_commission_percent: c.default_commission_percent ?? null }
          : { ownership_type: "owned", consignor_id: null, consignor_name: null, consignor_email: null, consignor_commission_percent: null };
        for (const i of items) { await base44.entities.Item.update(i.id, patch); n++; }
        onDone(c ? `${n} assigned to ${c.name}.` : `${n} marked as your own.`);
      }
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  const title = { timing: "Change timing", sale: "Move to a sale", consignor: "Assign a consignor" }[kind];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md rounded-[14px] font-sans">
        <DialogHeader>
          <DialogTitle className="font-sans text-lg font-semibold">{title}</DialogTitle>
          <DialogDescription className="text-[13px] text-[#6b6b6b]">{items.length} {items.length === 1 ? "lot" : "lots"} selected</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4 pt-1">
          {kind === "timing" && (
            <>
              {[["1stBid$ Preview", p1, setP1], ["Make It Mine", p2, setP2], ["PRI$OMETER", p3, setP3]].map(([label, v, set]) => (
                <Field key={label} label={label}>
                  <select className={INPUT} value={v} onChange={(e) => set(Number(e.target.value))}>
                    {HOURS.map(([h, l]) => <option key={h} value={h}>{l}</option>)}
                  </select>
                </Field>
              ))}
              {timingTargets.length < items.length && <Notice tone="plain">{items.length - timingTargets.length} of these are past their preview, so their timing stays as it is.</Notice>}
            </>
          )}
          {kind === "sale" && (
            <>
              <Field label="Sale">
                <select className={INPUT} value={sale} onChange={(e) => setSale(e.target.value)}>
                  {sales.map((s) => <option key={s.ref} value={s.ref}>{s.title}</option>)}
                  <option value="__new">A new sale…</option>
                  <option value="__single">No sale (single listings)</option>
                </select>
              </Field>
              {sale === "__new" && <Field label="Name of the new sale"><input className={INPUT} value={newSale} onChange={(e) => setNewSale(e.target.value)} placeholder="Spring Estates" autoFocus /></Field>}
            </>
          )}
          {kind === "consignor" && (
            consignors.length === 0
              ? <Notice tone="plain">You haven’t added any consignors yet. Add them on the Consignment screen first.</Notice>
              : (
                <Field label="Consignor">
                  <select className={INPUT} value={consignor} onChange={(e) => setConsignor(e.target.value)}>
                    {consignors.map((c) => <option key={c.id} value={c.id}>{c.name}{c.default_commission_percent != null ? ` · ${c.default_commission_percent}%` : ""}</option>)}
                    <option value="">None, they’re mine</option>
                  </select>
                </Field>
              )
          )}
          {error && <Notice tone="red">{error}</Notice>}
          <div className="flex justify-end gap-2 pt-1">
            <Btn size="sm" onClick={onClose}>Cancel</Btn>
            <Btn size="sm" variant="dark" onClick={run} disabled={busy || (kind === "consignor" && consignors.length === 0)}>{busy ? "Saving…" : "Apply"}</Btn>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
