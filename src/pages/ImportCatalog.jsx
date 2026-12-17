import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ev } from "@/api/evClient";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ChevronLeft, Link2, FileSpreadsheet, Loader2, CheckCircle2, AlertCircle, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import { parseCSV, readReserves } from "@/lib/csv";
import { gridKeyDown, selectOnFocus } from "@/lib/gridNav";
import { SUBCATEGORIES } from "@/lib/categoryConfig";

// Bring a past sale over: paste a LiveAuctioneers catalog link (or drop a spreadsheet),
// pick the lots, set prices and timing, and approve. Nothing goes live until you press approve.

const CATEGORIES = [
  ["fine_art", "Fine Art"], ["decorative_art", "Decorative Art"], ["jewelry", "Jewelry"],
  ["watches_clocks", "Watches & Clocks"], ["furniture", "Furniture"], ["asian_antiques", "Asian Art"],
  ["fashion_accessories", "Fashion"], ["collectibles", "Collectibles"], ["other", "Other"],
];

const RULES = [
  ["fine_art", /\b(painting|oil on|watercolou?r|gouache|pastel|etching|lithograph|engraving|aquatint|drawing|print|canvas|sculpture|bronze|bust|portrait|still life)\b/i],
  ["jewelry", /\b(ring|brooch|bracelet|necklace|earrings?|pendant|cufflinks?|diamond|sapphire|emerald|ruby|pearl|14k|18k|carat)\b/i],
  ["watches_clocks", /\b(clock|watch|chronograph|timepiece)\b/i],
  ["asian_antiques", /\b(chinese|japanese|meiji|ming|qing|cloisonn[eé]|korean|satsuma|imari|jade)\b/i],
  ["decorative_art", /\b(lamp|chandelier|sconce|vase|bowl|centerpiece|tray|tea set|coffee set|service|flatware|candelabra|mirror)\b/i],
  ["furniture", /\b(desk|table|chair|cabinet|settee|sofa|chest|dresser|bench|commode|bookcase|armoire|stool|whatnot|nightstand|plant stand)\b/i],
  ["fashion_accessories", /\b(handbag|purse|scarf|compact|hermes|chanel|louis vuitton)\b/i],
];
export function guessCategory(text) {
  for (const [cat, re] of RULES) if (re.test(text || "")) return cat;
  return "decorative_art";
}

// Round to tidy numbers without moving far from the estimate ($70 stays $70, $1,180 becomes $1,175)
const FIELD = "h-9 w-full border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

const STEPS = [[100, 5], [1000, 25], [5000, 50], [25000, 100], [Infinity, 250]];
const roundPrice = (v) => {
  if (!v || v <= 0) return "";
  const step = STEPS.find(([max]) => v <= max)[1];
  return String(Math.max(step, Math.round(v / step) * step));
};
const money = (n) => (n ? "$" + Number(n).toLocaleString("en-US") : "—");
const num = (v) => Number(String(v ?? "").replace(/[^0-9.]/g, "")) || 0;

// ── spreadsheet reading (CSV saved from Excel, Google Sheets, RFC exports) ───────────
const COLS = {
  title: [/^(lot )?title$/i, /^abstract$/i, /^name$/i, /^item( name)?$/i, /^description short$/i],
  description: [/^description$/i, /^desc$/i, /^lot description$/i, /^details$/i],
  lot_number: [/^lot ?(number|no\.?|#)?$/i],
  estimated_low: [/^(low|est\.? ?low|low ?est(imate)?|estimate low)$/i],
  estimated_high: [/^(high|est\.? ?high|high ?est(imate)?|estimate high)$/i],
  images: [/image/i, /photo/i, /picture/i],
  category: [/^category$/i],
  dimensions: [/dimension|measurement|size/i],
  sold: [/^(sold|status|result)$/i],
  hammer: [/hammer|price realized|sale price|sold price/i],
  opening: [/^opening( bid)?$/i],
  asking: [/pri\$?ometer/i, /^asking( price)?$/i],
  sale: [/^sale ?(name|title)$/i],
  reserve: [/^reserve( price)?$/i],
  maker: [/^(maker|artist|designer)$/i],
};

function rowsToLots(rows, fileName) {
  const head = rows[0].map((h) => h.trim());
  const idx = {};
  for (const [key, patterns] of Object.entries(COLS)) {
    if (key === "images") { idx.images = head.map((h, i) => (patterns.some((p) => p.test(h)) ? i : -1)).filter((i) => i >= 0); continue; }
    idx[key] = head.findIndex((h) => patterns.some((p) => p.test(h)));
  }
  const get = (r, k) => (idx[k] >= 0 ? String(r[idx[k]] ?? "").trim() : "");
  return rows.slice(1).map((r, n) => {
    const title = get(r, "title") || get(r, "description").slice(0, 120);
    const status = get(r, "sold").toLowerCase();
    const hammer = num(get(r, "hammer"));
    const sold = hammer > 0 || (status.includes("sold") && !status.includes("unsold") && !status.includes("not")) || status === "yes";
    const images = (idx.images || []).flatMap((i) => String(r[i] || "").split(/[\s,;|]+/)).filter((u) => /^https?:\/\//.test(u));
    return {
      source: "sheet", source_id: `${fileName}:${get(r, "lot_number") || n + 1}`,
      lot_number: get(r, "lot_number"), title, description: get(r, "description"),
      estimated_low: num(get(r, "estimated_low")) || null, estimated_high: num(get(r, "estimated_high")) || null,
      images, dimensions: get(r, "dimensions"), maker: get(r, "maker"),
      category_hint: get(r, "category"), sold, sale_price: hammer || null,
      asking_hint: num(get(r, "asking")), reserve_hint: num(get(r, "reserve")),
      opening_hint: num(get(r, "opening")), sale_name: get(r, "sale"),
    };
  }).filter((l) => l.title);
}

// The seller types the opening bid; nothing is carried over from the old sale
function openingFor(l) {
  return num(l.opening) || null;
}

// What's wrong with a lot's prices, in words, or null
function priceProblem(l) {
  const price = num(l.start), reserve = num(l.reserve), open = openingFor(l);
  if (!open) return "Needs an opening bid";
  if (!price) return "Needs a PRI$OMETER price";
  if (!reserve) return "Needs a reserve";
  if (reserve > price) return "Reserve is above the PRI$OMETER price";
  if (open > reserve) return "Opening bid is above the reserve";
  if (open >= price) return "PRI$OMETER price must be above the opening bid";
  return null;
}

function withDefaults(lots) {
  return lots.map((l) => {
    const start = l.asking_hint ? String(l.asking_hint) : "";
    const opening = l.opening_hint ? String(l.opening_hint) : "";
    const reserve = l.reserve_hint ? String(l.reserve_hint) : "";
    return { ...l, opening, selected: !l.sold, category: CATEGORIES.some(([c]) => c === l.category_hint) ? l.category_hint : guessCategory(`${l.title} ${l.short_description || ""}`), start, reserve };
  });
}

export default function ImportCatalog() {
  const navigate = useNavigate();
  const { user, isLoadingAuth } = useAuth();
  const isSeller = user && ["seller", "admin", "super_admin"].includes(user.role);

  const { data: profile } = useQuery({
    queryKey: ["import-profile", user?.email],
    queryFn: () => base44.entities.SellerProfile.filter({ user_email: user.email }).then((r) => r[0] || null),
    enabled: !!isSeller,
  });

  const [tab, setTab] = useState("link");
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [catalog, setCatalog] = useState(null);
  const [lots, setLots] = useState([]);
  const [show, setShow] = useState("unsold");
  const [confirmOwn, setConfirmOwn] = useState(false);
  const [saleName, setSaleName] = useState("");
  const [reserveFile, setReserveFile] = useState(null);
  const [useStartAsReserve, setUseStartAsReserve] = useState(false);
  const [timing, setTiming] = useState({ p1: 72, p2: 72, p3: 72, below: 10, startMode: "now", startAt: "" });
  const [progress, setProgress] = useState("");
  const [sorting, setSorting] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!profile) return;
    setTiming((t) => ({
      ...t,
      p1: profile.default_first_bids_hours || t.p1,
      p3: profile.default_prisometer_hours || t.p3,
      below: profile.default_below_reserve_percent || t.below,
    }));
  }, [profile]);

  const visible = useMemo(() => lots.map((l, i) => ({ ...l, i })).filter((l) => show === "all" || !l.sold), [lots, show]);
  const selected = lots.filter((l) => l.selected);
  const problems = selected.filter((l) => priceProblem(l));

  const setLot = (i, patch) => setLots((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const selectAll = (on) => setLots((ls) => ls.map((l) => (show === "all" || !l.sold ? { ...l, selected: on } : l)));
  // Reserves (and starting bids) from the seller's own records, matched by lot number
  const loadReserves = async (file, useStart = useStartAsReserve) => {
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
      const reserve = x.reserve || (useStart ? x.start : 0);
      if (!reserve) missing++;
      return { ...l, reserve: reserve ? String(reserve) : l.reserve };
    }));
    setReserveFile({ name: file.name, file, matched, missing });
  };

  // Category, subcategory, period and maker for each lot, 10 at a time, 3 requests in parallel
  const classifyAll = async (list) => {
    const todo = list.filter((l) => !l.sold).concat(list.filter((l) => l.sold));
    let done = 0;
    setSorting(`Sorting lots into categories… 0 of ${todo.length}`);
    const batches = [];
    for (let k = 0; k < todo.length; k += 10) batches.push(todo.slice(k, k + 10));
    const run = async () => {
      while (batches.length) {
        const b = batches.shift();
        try {
          const res = await ev.request("POST", "/import/classify", { lots: b.map((l) => ({ id: l.source_id, title: l.title, text: l.short_description || l.description || "", source: l.source })) });
          setLots((ls) => ls.map((l) => {
            const r = res[l.source_id];
            return r ? { ...l, category: r.category, subcategory: r.subcategory, period: r.period, style: r.style, maker: l.maker || r.maker, sorted_by: r.source } : l;
          }));
        } catch { /* keep the quick guess for this batch */ }
        done += b.length;
        setSorting(`Sorting lots into categories… ${Math.min(done, todo.length)} of ${todo.length}`);
      }
    };
    await Promise.all([run(), run(), run()]);
    setSorting("");
  };

  const findLots = async (e) => {
    e?.preventDefault();
    setError(""); setResult(null); setLoading(true);
    try {
      const data = await ev.request("POST", "/import/liveauctioneers", { url });
      setCatalog({ ...data.catalog, source: "liveauctioneers" });
      const fresh = withDefaults(data.lots);
      setLots(fresh);
      setConfirmOwn(data.catalog.matches_account);
      setShow("unsold");
      classifyAll(fresh);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const readSheet = async (file) => {
    setError(""); setResult(null);
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) { setError("Save the spreadsheet as CSV first (in Excel: File › Save As › CSV), then drop it here."); return; }
    const rows = parseCSV(await file.text());
    if (rows.length < 2) { setError("That file has no rows under the header."); return; }
    const parsed = rowsToLots(rows, file.name.replace(/\.csv$/i, ""));
    if (!parsed.length) { setError("No titles found. The file needs a column named Title (or Abstract, Name or Item)."); return; }
    setCatalog({ source: "sheet", title: file.name, house: profile?.display_name || "", total: parsed.length, sold: parsed.filter((l) => l.sold).length, unsold: parsed.filter((l) => !l.sold).length, matches_account: true });
    const fresh = withDefaults(parsed);
    setSaleName(parsed.find((l) => l.sale_name)?.sale_name || file.name.replace(/\.csv$/i, ""));
    setLots(fresh);
    setConfirmOwn(true);
    setShow("unsold");
    classifyAll(fresh);
  };

  const approve = async (asDraft) => {
    setError(""); setResult(null);
    const chosen = lots.filter((l) => l.selected);
    try {
      // Full descriptions, measurements and condition reports for LiveAuctioneers lots
      const laIds = chosen.filter((l) => l.source === "liveauctioneers").map((l) => l.source_id);
      const details = {};
      for (let k = 0; k < laIds.length; k += 40) {
        setProgress(`Reading descriptions ${Math.min(k + 40, laIds.length)} of ${laIds.length}…`);
        Object.assign(details, await ev.request("POST", "/import/liveauctioneers/details", { ids: laIds.slice(k, k + 40) }));
      }
      const startAt = timing.startMode === "date" && timing.startAt ? new Date(timing.startAt).toISOString() : null;
      // Every lot remembers the sale it came from, so sellers can switch between sales later
      const saleTitle = catalog.source === "liveauctioneers" ? (catalog.title || `Catalog ${catalog.id}`) : (saleName.trim() || catalog.title);
      const saleRef = catalog.source === "liveauctioneers" ? `liveauctioneers:${catalog.id}` : `sheet:${saleTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 80)}`;
      const payload = chosen.map((l) => {
        const d = details[l.source_id] || {};
        const description = [d.summary || l.description || l.short_description || "", d.reference ? `Reference: ${d.reference}` : ""].filter(Boolean).join("\n\n");
        return {
          source: l.source, source_id: l.source_id, lot_number: l.lot_number, title: l.title, category: l.category,
          description, keywords: d.keywords || "", dimensions: d.dimensions || l.dimensions || "", condition_notes: d.condition_notes || "", provenance: d.provenance || "",
          maker: l.maker || "", subcategory: l.subcategory || null, period: l.period || null, style: l.style || null, images: l.images, estimated_low: l.estimated_low, estimated_high: l.estimated_high,
          prisometer_start_price: num(l.start), reserve_price: num(l.reserve), opening_bid: openingFor(l),
          sale_ref: saleRef, sale_title: saleTitle, below_reserve_percent: Number(timing.below),
          first_bids_duration_hours: Number(timing.p1), phase_2_duration_hours: Number(timing.p2), prisometer_duration_hours: Number(timing.p3),
          start_at: startAt,
        };
      });
      const total = { live: 0, scheduled: 0, drafts: 0, skipped: [] };
      for (let k = 0; k < payload.length; k += 25) {
        setProgress(`Creating listings ${Math.min(k + 25, payload.length)} of ${payload.length}…`);
        const r = await ev.request("POST", "/import/approve", { lots: payload.slice(k, k + 25), as_draft: asDraft });
        total.live += r.live; total.scheduled += r.scheduled; total.drafts += r.drafts; total.skipped.push(...r.skipped);
      }
      setResult(total);
      setLots((ls) => ls.map((l) => (l.selected ? { ...l, selected: false, done: true } : l)));
    } catch (err) {
      setError(err.message);
    } finally {
      setProgress("");
    }
  };

  if (isLoadingAuth) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  if (!isSeller) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6">
        <div className="max-w-sm text-center space-y-4">
          <h1 className="font-serif text-2xl font-semibold">Gallery sign-in needed</h1>
          <p className="text-sm text-muted-foreground">Sign in with your gallery account to bring a catalog over.</p>
          <Button onClick={() => navigate("/login?next=/seller/import")}>Sign in</Button>
        </div>
      </div>
    );
  }

  const field = FIELD;

  return (
    <div className="min-h-screen bg-background pb-32">
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur px-6 py-3 flex items-center gap-4">
        <button onClick={() => navigate("/seller")} aria-label="Back to dashboard" className="text-muted-foreground hover:text-foreground transition-colors">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="flex-1">
          <p className="font-serif text-sm font-semibold">Bring a catalog over</p>
          <p className="text-[11px] text-muted-foreground">Signed in as {profile?.display_name || user.full_name || user.email}</p>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-6 py-10 space-y-10">
        {/* ── 1. where the catalog is ─────────────────────────────────── */}
        <section className="space-y-5 max-w-3xl">
          <h1 className="font-serif text-3xl font-semibold">Where is the catalog?</h1>
          <div className="flex border border-border w-fit" role="tablist">
            {[["link", "Catalog link", Link2], ["sheet", "Spreadsheet", FileSpreadsheet]].map(([k, label, Icon]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={cn("px-4 h-10 text-sm font-medium flex items-center gap-2", tab === k ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>
                <Icon className="w-4 h-4" /> {label}
              </button>
            ))}
          </div>
          {tab === "link" ? (
            <form onSubmit={findLots} className="space-y-2">
              <Label htmlFor="cat-url">LiveAuctioneers catalog link</Label>
              <div className="flex gap-2">
                <Input id="cat-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.liveauctioneers.com/catalog/340063_1850-to-1950-a-century-of-art/" />
                <Button type="submit" disabled={loading || !url.trim()} className="shrink-0">
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Find lots"}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">Works for any of your published or finished sales. Sold lots are set aside automatically.</p>
            </form>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="sheet">Spreadsheet (CSV)</Label>
              <Input id="sheet" type="file" accept=".csv,text/csv" onChange={(e) => readSheet(e.target.files?.[0])} />
              <p className="text-xs text-muted-foreground">Any layout. We look for columns like Title, Description, Lot, Low/High estimate, Image URLs, and Sold or Hammer. Excel files: save as CSV first.</p>
            </div>
          )}
          {error && <p role="alert" className="text-sm text-destructive flex items-start gap-2"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />{error}</p>}
        </section>

        {catalog && (
          <>
            {/* ── 2. what we found ───────────────────────────────────── */}
            <section className="space-y-4 border-t border-border pt-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-serif text-2xl font-semibold">{catalog.title || "Your sale"}</h2>
                  <p className="text-sm text-muted-foreground">
                    {catalog.house}{catalog.sale_date ? ` · ${new Date(catalog.sale_date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}` : ""}
                  </p>
                </div>
                <div className="flex gap-8 text-sm">
                  <div><p className="text-3xl font-semibold tabular-nums">{catalog.total}</p><p className="text-muted-foreground">lots</p></div>
                  <div><p className="text-3xl font-semibold tabular-nums">{catalog.sold}</p><p className="text-muted-foreground">sold</p></div>
                  <div><p className="text-3xl font-semibold tabular-nums text-primary">{catalog.unsold}</p><p className="text-muted-foreground">didn’t sell</p></div>
                </div>
              </div>
              {!catalog.matches_account && (
                <label className="flex items-start gap-3 border border-primary/40 bg-primary/5 p-4 text-sm">
                  <input type="checkbox" className="mt-1" checked={confirmOwn} onChange={(e) => setConfirmOwn(e.target.checked)} />
                  <span>This catalog is listed under <b>{catalog.house || "another name"}</b>, not your gallery name. Tick to confirm it’s yours and you have the right to sell these lots.</span>
                </label>
              )}
            </section>

            {/* ── 3. prices and timing ──────────────────────────────── */}
            <section className="grid gap-6 md:grid-cols-2 border border-border p-6">
              <div className="space-y-4">
                <div>
                  <h3 className="font-semibold">Prices</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">You type the prices for each lot in the list below, like a spreadsheet: Tab moves across, Enter moves down. Your original estimate is shown beside each lot. Each lot needs:</p>
                </div>
                <dl className="space-y-2 text-sm">
                  <div className="flex gap-3"><dt className="w-36 shrink-0 font-medium">PRI$OMETER price</dt><dd className="text-muted-foreground">Your asking price, shown from the start. Make It Mine buys at it. Keep it above the reserve.</dd></div>
                  <div className="flex gap-3"><dt className="w-36 shrink-0 font-medium">Reserve</dt><dd className="text-muted-foreground">The least you’ll accept. Buyers never see it.</dd></div>
                  <div className="flex gap-3"><dt className="w-36 shrink-0 font-medium">Opening bid</dt><dd className="text-muted-foreground">Where bidding starts. At or under the reserve.</dd></div>
                </dl>
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <Label htmlFor="bp">How far under the reserve the price can go</Label>
                    <p className="text-xs text-muted-foreground">Offers down there come to you to accept or decline.</p>
                  </div>
                  <select id="bp" className={cn(field, "w-24 shrink-0")} value={timing.below} onChange={(e) => setTiming({ ...timing, below: +e.target.value })}>
                    {[10, 15, 20].map((p) => <option key={p} value={p}>{p}%</option>)}
                  </select>
                </div>
                <div className="rounded-lg bg-neutral-50 p-4 space-y-2">
                  <p className="text-sm font-medium">Reserves from your records</p>
                  <p className="text-xs text-muted-foreground">Drop the CSV your auction software exports. We read only the lot number and reserve (and the starting bid, if you tick the box below), and match by lot number.</p>
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={useStartAsReserve} onChange={(e) => { setUseStartAsReserve(e.target.checked); if (reserveFile) loadReserves(reserveFile.file, e.target.checked); }} />
                    If a lot has no reserve, use its starting bid as the reserve
                  </label>
                  <label className="inline-flex items-center gap-2 h-8 px-3 border border-border bg-white text-xs cursor-pointer hover:border-foreground/40">
                    {reserveFile ? `Replace ${reserveFile.name}` : "Choose reserves CSV"}
                    <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => loadReserves(e.target.files?.[0])} />
                  </label>
                  {reserveFile && (
                    <p className="text-xs text-muted-foreground">
                      Matched {reserveFile.matched} {reserveFile.matched === 1 ? "lot" : "lots"}{reserveFile.missing ? `, ${reserveFile.missing} with no reserve in the file` : ""}.
                    </p>
                  )}
                </div>
                {catalog.source === "sheet" && (
                  <div className="space-y-1">
                    <Label htmlFor="sn">Sale name</Label>
                    <input id="sn" className={field} value={saleName} onChange={(e) => setSaleName(e.target.value)} placeholder="e.g. Spring Fine Art 2026" />
                    <p className="text-xs text-muted-foreground">These lots are grouped under this name in your inventory.</p>
                  </div>
                )}
              </div>
              <div className="space-y-3">
                <h3 className="font-semibold">Timing</h3>
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1"><Label htmlFor="p1">1stBid$™ preview (hours)</Label><input id="p1" type="number" min="1" className={field} value={timing.p1} onChange={(e) => setTiming({ ...timing, p1: e.target.value })} /></div>
                  <div className="space-y-1"><Label htmlFor="p2">Make It Mine (hours)</Label><input id="p2" type="number" min="1" className={field} value={timing.p2} onChange={(e) => setTiming({ ...timing, p2: e.target.value })} /></div>
                  <div className="space-y-1"><Label htmlFor="p3">PRI$OMETER™ (hours)</Label><input id="p3" type="number" min="1" className={field} value={timing.p3} onChange={(e) => setTiming({ ...timing, p3: e.target.value })} /></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="sm">Starts</Label>
                    <select id="sm" className={field} value={timing.startMode} onChange={(e) => setTiming({ ...timing, startMode: e.target.value })}>
                      <option value="now">As soon as I approve</option>
                      <option value="date">On a date</option>
                    </select>
                  </div>
                  {timing.startMode === "date" && (
                    <div className="space-y-1"><Label htmlFor="sa">Start date and time</Label><input id="sa" type="datetime-local" className={field} value={timing.startAt} onChange={(e) => setTiming({ ...timing, startAt: e.target.value })} /></div>
                  )}
                </div>
              </div>
            </section>

            {/* ── 4. the lots ───────────────────────────────────────── */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex border border-border">
                  {[["unsold", `Didn’t sell (${catalog.unsold})`], ["all", `All lots (${catalog.total})`]].map(([k, label]) => (
                    <button key={k} onClick={() => setShow(k)} aria-pressed={show === k}
                      className={cn("px-4 h-9 text-sm", show === k ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>{label}</button>
                  ))}
                </div>
                <div className="flex gap-3 text-sm">
                  <button className="underline underline-offset-4" onClick={() => selectAll(true)}>Select all</button>
                  <button className="underline underline-offset-4 text-muted-foreground" onClick={() => selectAll(false)}>Clear</button>
                </div>
              </div>

              <div className="hidden md:grid grid-cols-[28px_64px_minmax(0,1fr)_170px_120px_100px_110px_100px] gap-4 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <span /><span /><span>Lot</span><span>Category</span><span>Your estimate</span><span>Opening bid</span><span>PRI$OMETER price</span><span>Reserve</span>
              </div>
              <ul className="border-t border-border" data-grid>
                {visible.map((l) => {
                  const issue = l.selected ? priceProblem(l) : null;
                  const bad = !!issue;
                  return (
                    <li key={l.source_id} className={cn("grid grid-cols-[28px_72px_minmax(0,1fr)] md:grid-cols-[28px_64px_minmax(0,1fr)_170px_120px_100px_110px_100px] gap-x-4 gap-y-2 items-center px-3 py-3 border-b border-border", l.selected && "bg-secondary/40", l.done && "opacity-50")}>
                      <input type="checkbox" aria-label={`Select ${l.title}`} checked={!!l.selected} disabled={l.done} onChange={(e) => setLot(l.i, { selected: e.target.checked })} />
                      <div className="w-[64px] h-[64px] bg-white border border-border flex items-center justify-center overflow-hidden">
                        {l.images?.[0] ? <img src={l.images[0].replace("width=1600", "width=200")} alt="" loading="lazy" className="max-w-full max-h-full object-contain" /> : <span className="text-[10px] text-muted-foreground">No photo</span>}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium leading-snug line-clamp-2">{l.title}</p>
                        <p className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-x-3">
                          {l.lot_number && <span>Lot {l.lot_number}</span>}
                          <span>{l.images?.length || 0} photos</span>
                          {l.sold && <Badge variant="outline" className="text-[10px] py-0">Sold {l.sale_price ? money(l.sale_price) : ""}</Badge>}
                          {l.done && <span className="text-foreground">Listed</span>}
                          {l.link && <a href={l.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-foreground">Original <ExternalLink className="w-3 h-3" /></a>}
                        </p>
                      </div>
                      <div className="col-start-3 md:col-start-auto space-y-1">
                        <select aria-label="Category" className={field} value={l.category} onChange={(e) => setLot(l.i, { category: e.target.value, subcategory: null })}>
                          {CATEGORIES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                        </select>
                        <select aria-label="Subcategory" className={cn(field, "h-8 text-xs")} value={l.subcategory || ""} onChange={(e) => setLot(l.i, { subcategory: e.target.value || null })}>
                          <option value="">Subcategory…</option>
                          {(SUBCATEGORIES[l.category] || []).map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                        {l.period && <p className="text-[11px] text-muted-foreground">{l.period}{l.style ? ` · ${l.style}` : ""}</p>}
                      </div>
                      <div className="col-start-3 md:col-start-auto text-sm text-muted-foreground tabular-nums">
                        <p>{l.estimated_low ? <>{money(l.estimated_low)}{l.estimated_high ? ` – ${money(l.estimated_high)}` : ""}</> : "—"}</p>
                      </div>
                      {[["opening", "Opening bid"], ["start", "PRI$OMETER price"], ["reserve", "Reserve"]].map(([k, label]) => (
                        <input
                          key={k}
                          aria-label={`${label} for lot ${l.lot_number || l.title}`}
                          inputMode="numeric"
                          data-col={k}
                          disabled={l.done}
                          className={cn(field, "col-start-3 md:col-start-auto tabular-nums text-right", bad && !num(l[k]) && "border-destructive")}
                          value={l[k] || ""}
                          onChange={(e) => setLot(l.i, { [k]: e.target.value.replace(/[^0-9.]/g, ""), selected: true })}
                          onKeyDown={gridKeyDown}
                          onFocus={selectOnFocus}
                          placeholder="$"
                        />
                      ))}
                      {issue && <p className="col-start-3 md:col-span-6 md:col-start-3 text-[11px] text-destructive">{issue}</p>}
                    </li>
                  );
                })}
                {!visible.length && <li className="py-10 text-center text-sm text-muted-foreground">No lots to show.</li>}
              </ul>
            </section>

            {result && (
              <section className="border border-border p-6 space-y-3" aria-live="polite">
                <h2 className="font-serif text-xl font-semibold flex items-center gap-2"><CheckCircle2 className="w-5 h-5 text-primary" /> Done</h2>
                <p className="text-sm">
                  {result.live > 0 && <><b>{result.live}</b> live now in the 1stBid$™ preview. </>}
                  {result.scheduled > 0 && <><b>{result.scheduled}</b> scheduled. </>}
                  {result.drafts > 0 && <><b>{result.drafts}</b> saved as drafts to finish in Listing Studio. </>}
                </p>
                {result.skipped.length > 0 && (
                  <ul className="text-sm text-muted-foreground list-disc pl-5">
                    {result.skipped.map((s, i) => <li key={i}>{s.title}: {s.reason}</li>)}
                  </ul>
                )}
                <div className="flex gap-3">
                  <Link to="/seller?view=listings"><Button variant="outline" size="sm">See my listings</Button></Link>
                  {result.live > 0 && <Link to="/browse"><Button size="sm">See them live</Button></Link>}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* ── approve bar ─────────────────────────────────────────────── */}
      {catalog && (
        <div className="fixed bottom-0 inset-x-0 z-30 border-t border-border bg-background/95 backdrop-blur">
          <div className="max-w-6xl mx-auto px-6 py-4 flex flex-wrap items-center gap-4">
            <p className="text-sm flex-1 min-w-[200px]">
              {progress || sorting || (
                <>
                  <b>{selected.length}</b> selected
                  {problems.length > 0 && <span className="text-destructive"> · {problems.length} {problems.length === 1 ? "lot needs" : "lots need"} prices (marked in red)</span>}
                  {!confirmOwn && <span className="text-destructive"> · confirm the catalog is yours</span>}
                </>
              )}
            </p>
            <Button variant="outline" disabled={!selected.length || !confirmOwn || !!progress} onClick={() => approve(true)}>Save as drafts</Button>
            <Button disabled={!selected.length || problems.length > 0 || !confirmOwn || !!progress || (timing.startMode === "date" && !timing.startAt)} onClick={() => approve(false)}>
              {progress ? <Loader2 className="w-4 h-4 animate-spin" /> : `Put ${selected.length} up for sale`}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
