import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import { ev } from "@/api/evClient";
import { cn } from "@/lib/utils";
import { parseCSV, readReserves } from "@/lib/csv";
import { gridKeyDown, selectOnFocus } from "@/lib/gridNav";
import { CATEGORY_LABELS } from "@/lib/categoryConfig";
import { Btn, Card, Field, INPUT, Notice, PriceInput, Spinner, Thumb } from "../ui";
import { useProfile, useRefresh } from "../data";
import { HOURS, money, num, priceProblem } from "../lib";
import { CATEGORIES, guessCategory, rowsToLots } from "../importParse";

// Bring a sale over, in five steps: find it, choose lots, prices, timing, review and publish.
// Nothing goes live until the last step. Sold lots never leave the server (LiveAuctioneers) or the file (CSV).

const STEPS = ["Find the sale", "Choose lots", "Prices", "Timing", "Review and publish"];
const lotPrices = (l) => ({ opening_bid: l.opening, prisometer_start_price: l.start, reserve_price: l.reserve });

function withDefaults(lots) {
  return lots.map((l) => ({
    ...l,
    opening: l.opening_hint ? String(l.opening_hint) : "",
    start: l.asking_hint ? String(l.asking_hint) : "",
    reserve: l.reserve_hint ? String(l.reserve_hint) : "",
    selected: true,
    category: CATEGORIES.some(([c]) => c === l.category_hint) ? l.category_hint : guessCategory(`${l.title} ${l.short_description || ""}`),
  }));
}

function StepBar({ step, onGo, maxStep }) {
  return (
    <ol aria-label="Steps" className="m-0 flex list-none flex-wrap gap-2 p-0">
      {STEPS.map((s, k) => {
        const done = k < step, cur = k === step, reachable = k <= maxStep;
        return (
          <li key={s} aria-current={cur ? "step" : undefined}>
            <button type="button" disabled={!reachable || cur} onClick={() => onGo(k)}
              className={cn("flex h-8 items-center gap-1.5 rounded-2xl px-3 text-[13px] font-medium",
                cur ? "bg-[#171717] text-white" : done ? "bg-white text-[#171717] ring-1 ring-[#e7e5e4] hover:ring-[#a3a3a3]" : "bg-transparent text-[#6b6b6b] ring-1 ring-[#e7e5e4]")}>
              {done ? <span aria-hidden="true" className="text-[#1d6b3d]">✓</span> : <span>{k + 1} ·</span>}{s}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export default function SaleImport() {
  const [params] = useSearchParams();
  const { data: profile } = useProfile();
  const refresh = useRefresh();
  const [step, setStep] = useState(0);
  const [maxStep, setMaxStep] = useState(0);
  const [mode, setMode] = useState(params.get("from") === "sheet" ? "sheet" : "link");
  const [url, setUrl] = useState(params.get("url") || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [catalog, setCatalog] = useState(null);
  const [lots, setLots] = useState([]);
  const [confirmOwn, setConfirmOwn] = useState(false);
  const [saleName, setSaleName] = useState("");
  const [sorting, setSorting] = useState("");
  const [reserveFile, setReserveFile] = useState(null);
  const [useStart, setUseStart] = useState(false);
  const [view, setView] = useState("needs");
  const viewIds = useRef(null);
  const [bulkField, setBulkField] = useState("opening");
  const [bulkValue, setBulkValue] = useState("");
  const [chooseQ, setChooseQ] = useState("");
  const [timing, setTiming] = useState({ p1: 72, p2: 72, p3: 72, below: 10, startMode: "now", startAt: "" });
  const [progress, setProgress] = useState("");
  const [result, setResult] = useState(null);
  const auto = useRef(false);

  useEffect(() => {
    if (!profile) return;
    setTiming((t) => ({ ...t, p1: profile.default_first_bids_hours || t.p1, p2: profile.default_phase_2_hours || t.p2, p3: profile.default_prisometer_hours || t.p3, below: profile.default_below_reserve_percent || t.below }));
  }, [profile]);

  const go = (k) => { setStep(k); setMaxStep((m) => Math.max(m, k)); window.scrollTo(0, 0); };
  const setLot = (i, patch) => setLots((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const chosen = lots.filter((l) => l.selected);
  const issues = chosen.filter((l) => priceProblem(lotPrices(l)));

  const classifyAll = async (list) => {
    let done = 0;
    setSorting(`Sorting into categories… 0 of ${list.length}`);
    const batches = [];
    for (let k = 0; k < list.length; k += 10) batches.push(list.slice(k, k + 10));
    const run = async () => {
      while (batches.length) {
        const b = batches.shift();
        try {
          const res = await ev.request("POST", "/import/classify", { lots: b.map((l) => ({ id: l.source_id, title: l.title, text: l.short_description || l.description || "", source: l.source })) });
          setLots((ls) => ls.map((l) => { const r = res[l.source_id]; return r ? { ...l, category: r.category, subcategory: r.subcategory, period: r.period, style: r.style, maker: l.maker || r.maker } : l; }));
        } catch { /* keep the quick guess */ }
        done += b.length;
        setSorting(`Sorting into categories… ${Math.min(done, list.length)} of ${list.length}`);
      }
    };
    await Promise.all([run(), run(), run()]);
    setSorting("");
  };

  const findLots = async (e) => {
    e?.preventDefault();
    if (!url.trim()) return;
    setError(""); setResult(null); setLoading(true);
    try {
      const data = await ev.request("POST", "/import/liveauctioneers", { url: url.trim() });
      if (!data.lots.length) { setError("Every lot in that sale sold, so there’s nothing to bring over."); setLoading(false); return; }
      setCatalog({ ...data.catalog, source: "liveauctioneers" });
      const fresh = withDefaults(data.lots);
      setLots(fresh);
      setConfirmOwn(!!data.catalog.matches_account);
      setSaleName(data.catalog.title || "");
      go(1);
      classifyAll(fresh);
    } catch (err) { setError(err.message); }
    setLoading(false);
  };

  useEffect(() => { if (params.get("url") && !auto.current) { auto.current = true; findLots(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const readSheet = async (file) => {
    setError(""); setResult(null);
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) { setError("Save the spreadsheet as CSV first (in Excel: File › Save As › CSV), then choose it here."); return; }
    const rows = parseCSV(await file.text());
    if (rows.length < 2) { setError("That file has no rows under the header."); return; }
    const parsed = rowsToLots(rows, file.name.replace(/\.csv$/i, ""));
    if (!parsed.length) { setError("No titles found. The file needs a column named Title (or Abstract, Name or Item)."); return; }
    const unsold = parsed.filter((l) => !l.sold);
    if (!unsold.length) { setError("Every lot in that file sold, so there’s nothing to bring over."); return; }
    setCatalog({ source: "sheet", title: file.name, total: parsed.length, sold: parsed.length - unsold.length, unsold: unsold.length, matches_account: true });
    const fresh = withDefaults(unsold);
    setSaleName(parsed.find((l) => l.sale_name)?.sale_name || file.name.replace(/\.csv$/i, ""));
    setLots(fresh);
    setConfirmOwn(true);
    go(1);
    classifyAll(fresh);
  };

  const loadReserves = async (file, start = useStart) => {
    setError("");
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) { setError("Save the reserves spreadsheet as CSV first."); return; }
    const r = readReserves(await file.text());
    if (r.error) { setError(r.error); return; }
    const byLot = new Map(r.lines.map((x) => [String(x.lot).replace(/^0+(?=\d)/, ""), x]));
    let matched = 0, missing = 0;
    setLots((ls) => ls.map((l) => {
      const x = byLot.get(String(l.lot_number || "").replace(/^0+(?=\d)/, ""));
      if (!x) return l;
      matched++;
      const reserve = x.reserve || (start ? x.start : 0);
      if (!reserve) { missing++; return l; }
      return { ...l, reserve: String(reserve), reserve_from_file: true };
    }));
    setReserveFile({ name: file.name, file, matched, missing });
  };

  // The filtered list is fixed when you pick a filter, so a row doesn't jump away while you type in it
  const pickView = (v) => {
    setView(v);
    viewIds.current = v === "all" ? null : new Set(lots.filter((l) => l.selected && (v === "needs" ? priceProblem(lotPrices(l)) : !priceProblem(lotPrices(l)))).map((l) => l.source_id));
  };
  useEffect(() => { if (step === 2) pickView(issues.length ? "needs" : "all"); }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const priceRows = lots.map((l, i) => ({ ...l, i })).filter((l) => l.selected && (!viewIds.current || viewIds.current.has(l.source_id)));
  const applyBulk = () => {
    const v = num(bulkValue);
    if (!v) return;
    const ids = new Set(priceRows.map((l) => l.source_id));
    setLots((ls) => ls.map((l) => (ids.has(l.source_id) ? { ...l, [bulkField]: String(v) } : l)));
    setBulkValue("");
  };

  const approve = async (asDraft) => {
    setError(""); setResult(null);
    try {
      const laIds = chosen.filter((l) => l.source === "liveauctioneers").map((l) => l.source_id);
      const details = {};
      for (let k = 0; k < laIds.length; k += 40) {
        setProgress(`Reading descriptions ${Math.min(k + 40, laIds.length)} of ${laIds.length}…`);
        Object.assign(details, await ev.request("POST", "/import/liveauctioneers/details", { ids: laIds.slice(k, k + 40) }));
      }
      const startAt = timing.startMode === "date" && timing.startAt ? new Date(timing.startAt).toISOString() : null;
      const saleTitle = saleName.trim() || catalog.title || "Imported sale";
      const saleRef = catalog.source === "liveauctioneers" ? `liveauctioneers:${catalog.id}` : `sheet:${saleTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 80)}`;
      const toPayload = (l) => {
        const d = details[l.source_id] || {};
        const description = [d.summary || l.description || l.short_description || "", d.reference ? `Reference: ${d.reference}` : ""].filter(Boolean).join("\n\n");
        return {
          source: l.source, source_id: l.source_id, lot_number: l.lot_number, title: l.title, category: l.category,
          description, keywords: d.keywords || "", dimensions: d.dimensions || l.dimensions || "", condition_notes: d.condition_notes || "", provenance: d.provenance || "",
          maker: l.maker || "", subcategory: l.subcategory || null, period: l.period || null, style: l.style || null, images: l.images,
          estimated_low: l.estimated_low, estimated_high: l.estimated_high,
          prisometer_start_price: num(l.start), reserve_price: num(l.reserve), opening_bid: num(l.opening) || null,
          sale_ref: saleRef, sale_title: saleTitle, below_reserve_percent: Number(timing.below),
          first_bids_duration_hours: Number(timing.p1), phase_2_duration_hours: Number(timing.p2), prisometer_duration_hours: Number(timing.p3),
          start_at: startAt,
        };
      };
      // Lots still missing prices come over as drafts, so the work isn't lost
      const ready = asDraft ? [] : chosen.filter((l) => !priceProblem(lotPrices(l)));
      const drafts = asDraft ? chosen : chosen.filter((l) => priceProblem(lotPrices(l)));
      const total = { live: 0, scheduled: 0, drafts: 0, skipped: [], held: asDraft ? 0 : drafts.length, saleRef };
      const send = async (list, draft) => {
        const payload = list.map(toPayload);
        for (let k = 0; k < payload.length; k += 25) {
          setProgress(`Creating listings ${Math.min(k + 25, payload.length)} of ${payload.length}…`);
          const r = await ev.request("POST", "/import/approve", { lots: payload.slice(k, k + 25), as_draft: draft });
          total.live += r.live; total.scheduled += r.scheduled; total.drafts += r.drafts; total.skipped.push(...r.skipped);
        }
      };
      await send(ready, false);
      await send(drafts, true);
      setResult(total);
      await refresh("seller-items");
    } catch (err) { setError(err.message); }
    setProgress("");
  };

  const header = (
    <header className="flex flex-col gap-4">
      <p className="m-0 text-[13px] text-[#6b6b6b]"><Link to="/seller/add" className="hover:underline">Add items</Link> / {mode === "sheet" && !catalog ? "Bulk upload" : "Bring a sale over"}</p>
      <StepBar step={result ? 5 : step} maxStep={result ? -1 : maxStep} onGo={go} />
      {catalog && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="m-0 text-[28px] font-semibold leading-tight tracking-[-0.02em]">{saleName || catalog.title || "Your sale"}</h1>
            <p className="m-0 mt-1 text-sm text-[#525252]">{catalog.total} lots in the sale · {catalog.sold} sold and stay behind · <strong>{catalog.unsold} didn’t sell</strong>{chosen.length !== lots.length ? ` · ${chosen.length} chosen` : ""}</p>
          </div>
          {sorting && <span className="text-[13px] text-[#6b6b6b]">{sorting}</span>}
        </div>
      )}
    </header>
  );

  if (result) {
    return (
      <>
        {header}
        <Card className="flex flex-col gap-3 p-6">
          <h2 className="m-0 text-lg font-semibold">Done</h2>
          <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-sm">
            {result.live > 0 && <li>{result.live} live now in the 1stBid$ Preview</li>}
            {result.scheduled > 0 && <li>{result.scheduled} scheduled to start</li>}
            {result.drafts > 0 && <li>{result.drafts} saved as drafts{result.held ? ` (${result.held} still need prices)` : ""}</li>}
            {result.skipped.length > 0 && <li className="text-[#8a4207]">{result.skipped.length} skipped: {result.skipped.slice(0, 3).map((s) => `${s.title} (${s.reason})`).join("; ")}</li>}
          </ul>
          <div className="flex flex-wrap gap-2 pt-1">
            <Btn variant="dark" to={`/seller/inventory?sale=${encodeURIComponent(result.saleRef)}`}>Open this sale in inventory</Btn>
            <Btn to="/seller/add">Add more</Btn>
          </div>
        </Card>
      </>
    );
  }

  return (
    <>
      {header}
      {error && <Notice tone="red">{error}</Notice>}

      {step === 0 && (
        <Card className="flex max-w-3xl flex-col gap-5 p-6">
          <div role="tablist" aria-label="Where the sale is" className="flex w-fit rounded-[10px] border border-[#e7e5e4] p-1">
            {[["link", "LiveAuctioneers link"], ["sheet", "Spreadsheet (CSV)"]].map(([k, l]) => (
              <button key={k} role="tab" type="button" aria-selected={mode === k} onClick={() => { setMode(k); setError(""); }}
                className={cn("h-9 rounded-[7px] px-4 text-sm font-medium", mode === k ? "bg-[#171717] text-white" : "text-[#525252] hover:text-[#171717]")}>{l}</button>
            ))}
          </div>
          {mode === "link" ? (
            <form onSubmit={findLots} className="flex flex-col gap-2">
              <Field label="LiveAuctioneers catalog link" hint="Works for any of your published or finished sales. Sold lots are set aside automatically and never stored.">
                <div className="flex gap-2">
                  <input className={INPUT} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.liveauctioneers.com/catalog/340063_…" autoFocus />
                  <Btn variant="dark" type="submit" disabled={loading || !url.trim()}>{loading ? "Finding…" : "Find lots"}</Btn>
                </div>
              </Field>
            </form>
          ) : (
            <Field label="Spreadsheet" hint="Any layout. We look for Title, Description, Lot, Low and High estimate, Image URLs, and Sold or Hammer. Rows that sold are dropped and never sent. From Excel, save as CSV first.">
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-dashed border-[#d4d4d4] px-4 py-10 text-sm text-[#525252] hover:border-[#a3a3a3] focus-within:ring-2 focus-within:ring-[#171717]">
                Choose a CSV file
                <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => readSheet(e.target.files?.[0])} />
              </label>
            </Field>
          )}
          {loading && <Spinner />}
        </Card>
      )}

      {step === 1 && (
        <ChooseLots lots={lots} setLots={setLots} q={chooseQ} setQ={setChooseQ} catalog={catalog} confirmOwn={confirmOwn} setConfirmOwn={setConfirmOwn}
          saleName={saleName} setSaleName={setSaleName} onNext={() => go(2)} />
      )}

      {step === 2 && (
        <>
          <Card className="grid gap-5 p-5 lg:grid-cols-2">
            <div className="flex flex-col gap-2">
              <p className="m-0 text-sm font-semibold">Reserves from your records</p>
              {reserveFile ? (
                <p className="m-0 text-[13px] text-[#525252]">{reserveFile.name} · {reserveFile.matched} matched by lot number{reserveFile.missing ? ` · ${reserveFile.missing} have no reserve` : ""}</p>
              ) : <p className="m-0 text-[13px] text-[#6b6b6b]">Optional. Drop the CSV your auction software exports. Only the lot number, reserve and starting bid are read.</p>}
              <label className="flex items-center gap-2 text-[13px]">
                <input type="checkbox" checked={useStart} onChange={(e) => { setUseStart(e.target.checked); if (reserveFile) loadReserves(reserveFile.file, e.target.checked); }} />
                If a lot has no reserve, use its starting bid from the file
              </label>
              <label className="inline-flex h-9 w-fit cursor-pointer items-center rounded-[9px] border border-[#e7e5e4] bg-white px-3.5 text-[13px] font-semibold hover:bg-[#fafaf9] focus-within:ring-2 focus-within:ring-[#171717]">
                {reserveFile ? "Replace file" : "Choose reserves CSV"}
                <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { loadReserves(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            </div>
            <div className="flex flex-col gap-2">
              <p className="m-0 text-sm font-semibold">Set many at once</p>
              <p className="m-0 text-[13px] text-[#6b6b6b]">Fills the price for every lot in the list below.</p>
              <div className="flex flex-wrap gap-2">
                <select aria-label="Which price" value={bulkField} onChange={(e) => setBulkField(e.target.value)} className="h-9 rounded-[9px] border border-[#e7e5e4] bg-white px-2.5 text-sm">
                  <option value="opening">Opening bid</option><option value="start">PRI$OMETER price</option><option value="reserve">Reserve</option>
                </select>
                <input aria-label="Amount" inputMode="numeric" placeholder="$" value={bulkValue} onChange={(e) => setBulkValue(e.target.value.replace(/[^0-9.,]/g, ""))} className="h-9 w-28 rounded-[9px] border border-[#e7e5e4] px-2.5 text-right text-sm" />
                <Btn size="sm" variant="dark" onClick={applyBulk} disabled={!num(bulkValue)}>Apply to {priceRows.length}</Btn>
              </div>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-[#f0efed] px-5 py-3">
              {[["needs", "Needs prices", issues.length], ["ready", "Ready", chosen.length - issues.length], ["all", "All", chosen.length]].map(([k, l, c]) => (
                <button key={k} type="button" onClick={() => pickView(k)} aria-pressed={view === k}
                  className={cn("h-8 rounded-2xl border px-3 text-[13px] font-medium", view === k ? "border-[#171717] bg-[#171717] text-white" : "border-[#e7e5e4] text-[#404040]")}>{l} <span className="opacity-60">{c}</span></button>
              ))}
              <span className="ml-auto hidden text-xs text-[#6b6b6b] md:inline">Tab moves across · Enter moves down · the list holds still while you type</span>
            </div>
            <div className="overflow-x-auto" data-grid>
              <table className="w-full min-w-[920px] text-sm">
                <thead>
                  <tr className="bg-[#fafaf9] text-left text-xs text-[#6b6b6b]">
                    <th scope="col" className="w-14 px-4 py-3 font-semibold">Lot</th>
                    <th scope="col" className="px-3 py-3 font-semibold">Item</th>
                    <th scope="col" className="w-[150px] whitespace-nowrap px-3 py-3 text-right font-semibold">Your estimate</th>
                    <th scope="col" className="w-[112px] px-3 py-3 text-right font-semibold">Opening bid</th>
                    <th scope="col" className="w-[112px] px-3 py-3 text-right font-semibold">PRI$OMETER</th>
                    <th scope="col" className="w-[112px] px-3 py-3 text-right font-semibold">Reserve</th>
                    <th scope="col" className="w-[200px] px-4 py-3 font-semibold">Check</th>
                  </tr>
                </thead>
                <tbody>
                  {priceRows.length === 0 && <tr><td colSpan={7} className="px-5 py-8 text-center text-sm text-[#6b6b6b]">{view === "needs" ? "Every chosen lot has its prices." : "No lots here."}</td></tr>}
                  {priceRows.map((l) => {
                    const p = priceProblem(lotPrices(l));
                    return (
                      <tr key={l.source_id} className={cn("border-t border-[#f0efed]", p && "bg-[#fffcf7]")}>
                        <td className="px-4 py-2.5 tabular-nums text-[#525252]">{l.lot_number}</td>
                        <th scope="row" className="px-3 py-2.5 text-left font-normal">
                          <div className="flex items-center gap-3"><Thumb item={l} size={36} />
                            <span className="min-w-0"><span className="block truncate font-medium">{l.title}</span><span className="block truncate text-xs text-[#6b6b6b]">{[CATEGORY_LABELS[l.category], l.subcategory].filter(Boolean).join(" · ")}</span></span>
                          </div>
                        </th>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-[#6b6b6b]">{l.estimated_low ? `${money(l.estimated_low)}${l.estimated_high ? `–${money(l.estimated_high)}` : ""}` : "—"}</td>
                        {[["opening", "Opening bid"], ["start", "PRI$OMETER price"], ["reserve", "Reserve"]].map(([f, label]) => (
                          <td key={f} className="px-3 py-2 text-right">
                            <PriceInput label={`${label}, lot ${l.lot_number || l.title}`} data-col={f} value={l[f]} onChange={(v) => setLot(l.i, { [f]: v })} onKeyDown={gridKeyDown} onFocus={selectOnFocus} />
                          </td>
                        ))}
                        <td className={cn("px-4 py-2.5 text-xs", p ? "text-[#8a4207]" : "text-[#1d6b3d]")}>{p || "Ready"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
          <div className="flex flex-wrap items-center justify-end gap-3">
            {issues.length > 0 && <span className="text-[13px] text-[#8a4207]">{issues.length} still {issues.length === 1 ? "needs" : "need"} prices. They’ll come over as drafts.</span>}
            <Btn onClick={() => go(1)}>Back</Btn>
            <Btn variant="dark" onClick={() => go(3)}>Next: timing</Btn>
          </div>
        </>
      )}

      {step === 3 && (
        <Card className="flex max-w-3xl flex-col gap-5 p-6">
          <h2 className="m-0 text-base font-semibold">Timing</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Starts">
              <select className={INPUT} value={timing.startMode} onChange={(e) => setTiming({ ...timing, startMode: e.target.value })}>
                <option value="now">When I publish</option><option value="date">On a date</option>
              </select>
            </Field>
            {timing.startMode === "date" && <Field label="Start date and time"><input type="datetime-local" className={INPUT} value={timing.startAt} onChange={(e) => setTiming({ ...timing, startAt: e.target.value })} /></Field>}
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {[["p1", "1stBid$ Preview"], ["p2", "Make It Mine"], ["p3", "PRI$OMETER"]].map(([k, l]) => (
              <Field key={k} label={l}><select className={INPUT} value={timing[k]} onChange={(e) => setTiming({ ...timing, [k]: Number(e.target.value) })}>{HOURS.map(([h, t]) => <option key={h} value={h}>{t}</option>)}</select></Field>
            ))}
          </div>
          <Field label="How far under the reserve the price can go" hint="Offers down there come to you to accept or decline." className="max-w-sm">
            <select className={INPUT} value={timing.below} onChange={(e) => setTiming({ ...timing, below: Number(e.target.value) })}>{[10, 15, 20].map((p) => <option key={p} value={p}>{p}%</option>)}</select>
          </Field>
          <p className="m-0 text-xs text-[#6b6b6b]">The PRI$OMETER’s end is never shown to buyers. Each lot runs a little shorter or longer than you pick, by up to half a day, so buyers can’t work out your reserves from how fast prices move.</p>
          <div className="flex justify-end gap-2"><Btn onClick={() => go(2)}>Back</Btn><Btn variant="dark" onClick={() => go(4)}>Next: review</Btn></div>
        </Card>
      )}

      {step === 4 && (
        <Card className="flex max-w-3xl flex-col gap-5 p-6">
          <h2 className="m-0 text-base font-semibold">Review and publish</h2>
          <dl className="m-0 grid grid-cols-[minmax(0,1fr)_auto] gap-y-2.5 text-sm">
            <dt className="text-[#525252]">Sale name in your inventory</dt><dd className="m-0 font-medium">{saleName || catalog?.title}</dd>
            <dt className="text-[#525252]">Lots chosen</dt><dd className="m-0 font-medium tabular-nums">{chosen.length}</dd>
            <dt className="text-[#525252]">Ready to go live</dt><dd className="m-0 font-medium tabular-nums">{chosen.length - issues.length}</dd>
            <dt className="text-[#525252]">Still need prices (come over as drafts)</dt><dd className={cn("m-0 font-medium tabular-nums", issues.length && "text-[#8a4207]")}>{issues.length}</dd>
            <dt className="text-[#525252]">Starts</dt><dd className="m-0 font-medium">{timing.startMode === "date" && timing.startAt ? new Date(timing.startAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : "When you publish"}</dd>
            <dt className="text-[#525252]">Preview · Make It Mine · PRI$OMETER</dt><dd className="m-0 font-medium">{[timing.p1, timing.p2, timing.p3].map((h) => HOURS.find(([x]) => x === h)?.[1] || `${h}h`).join(" · ")}</dd>
          </dl>
          {!confirmOwn && (
            <label className="flex items-start gap-3 rounded-[10px] border border-[#f3d9b5] bg-[#fff8ef] p-4 text-sm text-[#8a4207]">
              <input type="checkbox" className="mt-1" checked={confirmOwn} onChange={(e) => setConfirmOwn(e.target.checked)} />
              <span>This catalog is listed under <b>{catalog?.house || "another name"}</b>, not your gallery name. Tick to confirm it’s yours and you have the right to sell these lots.</span>
            </label>
          )}
          {progress && <Notice tone="plain">{progress}</Notice>}
          <div className="flex flex-wrap justify-end gap-2">
            <Btn onClick={() => go(3)} disabled={!!progress}>Back</Btn>
            <Btn onClick={() => approve(true)} disabled={!confirmOwn || !!progress || !chosen.length}>Save all as drafts</Btn>
            <Btn variant="red" onClick={() => approve(false)} disabled={!confirmOwn || !!progress || chosen.length === issues.length}>
              {timing.startMode === "date" ? "Schedule" : "Publish"} {chosen.length - issues.length}{issues.length ? `, draft ${issues.length}` : ""}
            </Btn>
          </div>
        </Card>
      )}
    </>
  );
}

function ChooseLots({ lots, setLots, q, setQ, catalog, saleName, setSaleName, onNext }) {
  const needle = q.trim().toLowerCase();
  const rows = useMemo(() => lots.map((l, i) => ({ ...l, i })).filter((l) => !needle || `${l.title} ${l.lot_number}`.toLowerCase().includes(needle)), [lots, needle]);
  const chosen = lots.filter((l) => l.selected).length;
  const allOn = rows.length > 0 && rows.every((l) => l.selected);
  const setAll = (on) => { const ids = new Set(rows.map((r) => r.source_id)); setLots((ls) => ls.map((l) => (ids.has(l.source_id) ? { ...l, selected: on } : l))); };
  return (
    <>
      <Card className="grid gap-4 p-5 md:grid-cols-[1fr_auto] md:items-end">
        <Field label="Sale name in your inventory" hint="Lots are grouped under this name, so you can switch between sales.">
          <input className={INPUT} value={saleName} onChange={(e) => setSaleName(e.target.value)} placeholder={catalog?.title || "Spring Estates"} />
        </Field>
        <Btn variant="dark" onClick={onNext} disabled={!chosen}>Next: prices for {chosen}</Btn>
      </Card>
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-[#f0efed] px-5 py-3">
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={allOn} onChange={(e) => setAll(e.target.checked)} /> {allOn ? "Unselect" : "Select"} {needle ? "these" : "all"}</label>
          <span className="text-[13px] text-[#6b6b6b]">{chosen} of {lots.length} chosen</span>
          <label className="ml-auto flex h-9 w-full items-center gap-2 rounded-[10px] border border-[#e7e5e4] px-3 text-sm text-[#6b6b6b] sm:w-72">
            <Search className="h-4 w-4" aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a lot" aria-label="Find a lot" className="min-w-0 flex-1 border-0 bg-transparent text-[#171717] outline-none" />
          </label>
        </div>
        <ul className="m-0 grid list-none gap-px bg-[#f0efed] p-0 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((l) => (
            <li key={l.source_id} className="bg-white">
              <label className={cn("flex cursor-pointer items-center gap-3 px-4 py-3", !l.selected && "opacity-60")}>
                <input type="checkbox" checked={!!l.selected} onChange={(e) => setLots((ls) => ls.map((x, j) => (j === l.i ? { ...x, selected: e.target.checked } : x)))} />
                <Thumb item={l} size={48} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{l.title}</span>
                  <span className="block truncate text-xs text-[#6b6b6b]">{[l.lot_number && `Lot ${l.lot_number}`, CATEGORY_LABELS[l.category], l.estimated_low ? `est. ${money(l.estimated_low)}${l.estimated_high ? `–${money(l.estimated_high)}` : ""}` : null].filter(Boolean).join(" · ")}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
