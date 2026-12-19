import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FileUp, X, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Btn } from "../ui";
import { base44 } from "@/api/base44Client";
import { ev } from "@/api/evClient";
import { readReserves, toNumber } from "@/lib/csv";

// "Add reserves from your records": the seller drops the CSV their auction software exports.
// Only lot number, reserve and starting bid are read and sent; the rest of the file stays on
// their computer. Lots are matched by lot number within the chosen sale.
export default function ReservesPanel({ saleRef, saleTitle, onClose, onDone }) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState(null);
  const [parsed, setParsed] = useState(null);
  const [fileSale, setFileSale] = useState("");
  const [useStart, setUseStart] = useState(false);
  const [preview, setPreview] = useState(null);
  const [prices, setPrices] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);

  const rowsToSend = () => {
    if (!parsed) return [];
    return parsed.lines
      .filter((l) => !fileSale || l.sale === fileSale)
      .map(({ lot, reserve, start }) => ({ lot, reserve, start }));
  };

  const check = async (p = parsed, sale = fileSale, start = useStart) => {
    if (!p) return;
    setBusy(true); setError("");
    try {
      const rows = p.lines.filter((l) => !sale || l.sale === sale).map(({ lot, reserve, start: s }) => ({ lot, reserve, start: s }));
      setPreview(await ev.request("POST", "/import/reserves", { sale_ref: saleRef, rows, use_start_when_missing: start }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (f) => {
    setError(""); setPreview(null); setDone(null);
    if (!f) return;
    if (!/\.csv$/i.test(f.name)) { setError("Save the spreadsheet as CSV first (in Excel: File › Save As › CSV)."); return; }
    const p = readReserves(await f.text());
    if (p.error) { setError(p.error); return; }
    setFile(f.name);
    setParsed(p);
    const sale = p.sales.length > 1 ? p.sales[0] : "";
    setFileSale(sale);
    check(p, sale, useStart);
  };

  const apply = async () => {
    setBusy(true); setError("");
    try {
      const r = await ev.request("POST", "/import/reserves", { sale_ref: saleRef, rows: rowsToSend(), use_start_when_missing: useStart, apply: true });
      // New PRI$OMETER prices the seller typed for lots whose reserve was above it
      let repriced = 0;
      for (const [id, v] of Object.entries(prices)) {
        const price = toNumber(v);
        if (!price) continue;
        const lot = [...(preview?.above_price || []), ...(preview?.opening_at_price || [])].find((x) => x.id === id);
        const patch = { prisometer_start_price: price };
        if (lot) patch.current_price = price;
        await base44.entities.Item.update(id, patch);
        repriced++;
      }
      queryClient.invalidateQueries({ queryKey: ["seller-items"] });
      setDone({ ...r, repriced });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const needsPrice = preview ? [...preview.above_price, ...preview.opening_at_price] : [];
  const stillOpen = needsPrice.filter((l) => !toNumber(prices[l.id])).length;

  return (
    <div className="rounded-[14px] border border-[#e7e5e4] bg-white">
      <div className="flex items-start justify-between gap-4 border-b border-[#f0efed] px-5 py-4">
        <div>
          <p className="m-0 text-base font-semibold">Add reserves from your records</p>
          <p className="m-0 mt-1 text-[13px] text-[#6b6b6b]">
            For <b>{saleTitle}</b>. Drop the CSV your auction software exports. We read only the lot number, reserve and starting bid, and match lots by lot number.
          </p>
        </div>
        <button onClick={onClose} aria-label="Close" className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6b6b6b] hover:bg-[#f5f5f4]"><X className="w-4 h-4" /></button>
      </div>

      <div className="px-5 py-4 space-y-4">
        {done ? (
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="text-sm space-y-1">
              <p className="font-medium">Reserves added to {done.updated} {done.updated === 1 ? "item" : "items"}.</p>
              {done.repriced > 0 && <p className="text-[#6b6b6b]">New PRI$OMETER price on {done.repriced} {done.repriced === 1 ? "item" : "items"}.</p>}
              {done.no_reserve.length > 0 && <p className="text-[#6b6b6b]">{done.no_reserve.length} still have no reserve in the file.</p>}
              <Btn size="sm" className="mt-2" onClick={() => (onDone || onClose)()}>Done</Btn>
            </div>
          </div>
        ) : (
          <>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-dashed border-[#d4d4d4] px-4 py-6 text-sm text-[#6b6b6b] hover:border-[#a3a3a3]">
              <FileUp className="w-4 h-4" />
              {file ? <span className="text-foreground">{file}</span> : <span>Choose a CSV file</span>}
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
            </label>

            {parsed?.sales.length > 1 && (
              <div className="flex items-center gap-2 text-sm">
                <span className="text-[#6b6b6b]">This file has more than one sale. Use rows from</span>
                <select className="h-8 rounded-lg border border-[#e7e5e4] bg-white px-2 text-sm" value={fileSale} onChange={(e) => { setFileSale(e.target.value); check(parsed, e.target.value, useStart); }}>
                  {parsed.sales.map((s) => <option key={s} value={s}>Sale {s}</option>)}
                </select>
              </div>
            )}

            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5" checked={useStart} onChange={(e) => { setUseStart(e.target.checked); check(parsed, fileSale, e.target.checked); }} />
              <span>If an item has no reserve, use its starting bid from the file</span>
            </label>

            {error && <p className="text-sm text-[#b4091a]">{error}</p>}
            {busy && !preview && <p className="text-sm text-[#6b6b6b]">Checking the file…</p>}

            {preview && (
              <div className="space-y-3 text-sm">
                <p>
                  <b>{preview.matched}</b> of {preview.lots_in_sale} lots in this sale found in the file.
                  {preview.unmatched_rows > 0 && <span className="text-[#6b6b6b]"> {preview.unmatched_rows} rows in the file aren’t items in this sale (sold or not brought over).</span>}
                </p>
                {preview.no_reserve.length > 0 && (
                  <p className="text-[#8a4207]">{preview.no_reserve.length} {preview.no_reserve.length === 1 ? "item has" : "items have"} no reserve in the file and will keep their current one.</p>
                )}
                {preview.locked.length > 0 && (
                  <p className="text-[#6b6b6b]">{preview.locked.length} sold or awaiting your decision, so left as they are.</p>
                )}

                {needsPrice.length > 0 && (
                  <div className="overflow-hidden rounded-[10px] border border-[#f3d9b5] bg-[#fff8ef]">
                    <div className="flex items-start gap-2 border-b border-[#f3d9b5] px-4 py-3">
                      <AlertTriangle className="w-4 h-4 text-[#8a4207] shrink-0 mt-0.5" />
                      <p className="text-[#8a4207]">
                        {needsPrice.length} {needsPrice.length === 1 ? "item needs" : "items need"} a higher PRI$OMETER price. The asking price has to sit above the reserve, with room above the opening bid for buyers to bid.
                      </p>
                    </div>
                    <ul className="divide-y divide-[#f3d9b5] max-h-72 overflow-y-auto">
                      {needsPrice.map((l) => (
                        <li key={l.id} className="flex items-center gap-3 px-4 py-2">
                          <span className="w-10 shrink-0 text-xs text-[#6b6b6b] tabular-nums">#{l.lot}</span>
                          <span className="min-w-0 flex-1 truncate">{l.title}</span>
                          <span className="shrink-0 text-xs text-[#6b6b6b] tabular-nums">
                            {l.reserve ? `reserve $${l.reserve.toLocaleString("en-US")}` : `opening $${l.opening.toLocaleString("en-US")}`} · now ${l.price.toLocaleString("en-US")}
                          </span>
                          <input
                            aria-label={`New PRI$OMETER price for item ${l.lot}`}
                            inputMode="numeric"
                            placeholder="New price"
                            className="h-8 w-24 shrink-0 rounded-lg border border-[#e7e5e4] bg-white px-2 text-right text-sm tabular-nums"
                            value={prices[l.id] || ""}
                            onChange={(e) => setPrices((p) => ({ ...p, [l.id]: e.target.value.replace(/[^0-9.]/g, "") }))}
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Btn variant="dark" size="sm" onClick={apply} disabled={busy || !preview.matched}>
                    {busy ? "Saving…" : `Add reserves to ${preview.matched - preview.no_reserve.length - preview.locked.length} items`}
                  </Btn>
                  {stillOpen > 0 && <span className="text-xs text-[#6b6b6b]">{stillOpen} without a new price will keep their current one. You can change them later.</span>}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
