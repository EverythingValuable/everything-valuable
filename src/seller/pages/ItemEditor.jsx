import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Plus, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import CoverStudio from "../CoverStudio";
import DimensionsCalculator from "../DimensionsCalculator";
import SectionJump from "../SectionJump";
import { ev } from "@/api/evClient";
import { cn } from "@/lib/utils";
import { MAIN_CATEGORIES, SUBCATEGORIES, PERIODS } from "@/lib/categoryConfig";
import { Btn, Card, Field, INPUT, TEXTAREA, Notice, Spinner, StatusChip } from "../ui";
import { useConsignors, useProfile, useRefresh } from "../data";
import { LIVE, money, num, openingLocked, priceProblem, pricesLocked, publishProblems, endsLabel } from "../lib";
import TimingFields, { describeTiming, fromLocalInput, timingFromItem, timingToPlan, toLocalInput } from "../components/TimingFields";
import { daysLabel } from "@/lib/timing";
import ScreenshotFill from "../components/ScreenshotFill";

const CONDITIONS = [["excellent", "Excellent"], ["very_good", "Very good"], ["good", "Good"], ["fair", "Fair"], ["as_is", "As is"]];
const EDITABLE = ["draft", "unsold", "scheduled", "declined"];

const blank = (profile) => ({
  title: "", category: "", subcategory: "", maker: "", period: "", style: "", description: "",
  dimensions: "", condition: "", condition_notes: "", provenance: "", images: [],
  opening_bid: "", prisometer_start_price: "", reserve_price: "",
  below_reserve_percent: profile?.default_below_reserve_percent || 10,
  timing: timingFromItem({}, profile), liveEnd: "",
  shipping_notes: "",
  consignor_id: "", consignor_commission_percent: "", inventory_number: "",
});

// One line about how buyers get their items, from the seller's Account settings
function shippingSummary(p, place) {
  const ways = [];
  if (p?.pickup_available !== false) ways.push(`pickup${place ? ` in ${place}` : ""}`);
  if (p?.seller_ships) ways.push("you ship");
  const n = (p?.shippers || []).length;
  if (n) ways.push(`${n} shipper${n === 1 ? "" : "s"} listed`);
  return ways.length ? `Buyers see: ${ways.join(", ")}.` : "You haven't set up shipping or pickup yet.";
}

const fromItem = (item, profile) => ({
  ...blank(profile),
  ...Object.fromEntries(Object.entries(item).filter(([, v]) => v !== null && v !== undefined)),
  opening_bid: item.opening_bid ? String(item.opening_bid) : "",
  prisometer_start_price: item.prisometer_start_price ? String(item.prisometer_start_price) : "",
  reserve_price: item.reserve_price ? String(item.reserve_price) : "",
  consignor_commission_percent: item.consignor_commission_percent ?? "",
  timing: timingFromItem(item, profile), liveEnd: toLocalInput(item.first_bids_end),
});

// Timing fields to save: the plan on drafts; on a lot in its preview, its end and the later lengths
function timingPayload(form, status, item) {
  if (["draft", "unsold", "scheduled", "declined"].includes(status)) return timingToPlan(form.timing);
  if (status === "first_bids") {
    const out = { phase_2_duration_hours: form.timing.p2Days * 24, prisometer_duration_hours: form.timing.p3Days * 24 };
    if (form.liveEnd && form.liveEnd !== toLocalInput(item?.first_bids_end)) out.first_bids_end = fromLocalInput(form.liveEnd);
    return out;
  }
  return {};
}

function payloadOf(form, consignors, status = "draft", item = null) {
  const c = consignors.find((x) => x.id === form.consignor_id);
  return {
    title: form.title.trim(), category: form.category || null, subcategory: form.subcategory || null,
    maker: form.maker || null, period: form.period || null, style: form.style || null,
    description: form.description || null, dimensions: form.dimensions || null, condition: form.condition || null,
    inventory_number: form.inventory_number?.trim() || null,
    condition_notes: form.condition_notes || null, provenance: form.provenance || null, images: form.images, cover_original: form.cover_original || null, cover_studio: form.cover_studio || null,
    opening_bid: num(form.opening_bid) || null, prisometer_start_price: num(form.prisometer_start_price) || null,
    reserve_price: num(form.reserve_price) || null, below_reserve_percent: Number(form.below_reserve_percent) || 10,
    ...timingPayload(form, status, item),
    shipping_notes: form.shipping_notes || null,
    ownership_type: c ? "consignment" : "owned", consignor_id: c?.id || null, consignor_name: c?.name || null,
    consignor_email: c?.email || null, consignor_commission_percent: c ? num(form.consignor_commission_percent) || c.default_commission_percent || null : null,
  };
}

// The price ladder: where the four prices sit, so the order is easy to see.
// Labels that would overlap drop to the next line.
function Ladder({ open, price, reserve, floor }) {
  const top = Math.max(price, reserve, open, 1) * 1.08;
  const at = (v) => Math.max(2, Math.min(98, (v / top) * 100));
  const marks = [
    ["Opening", open, "#a3a3a3"], ["Lowest", floor, "#d4d4d4"], ["Reserve", reserve, "#b45309"], ["PRI$OMETER", price, "#D60A1B"],
  ].filter(([, v]) => v > 0).sort((x, y) => x[1] - y[1]);
  const lastAt = [];
  const placed = marks.map(([label, v, color]) => {
    const x = at(v);
    let row = lastAt.findIndex((p) => x - p > 22);
    if (row < 0) row = lastAt.length;
    lastAt[row] = x;
    return { label, v, color, x, row };
  });
  const rows = Math.max(1, lastAt.length);
  return (
    <div className="relative mt-2" style={{ height: 34 + rows * 18 }} aria-hidden="true">
      <div className="absolute left-0 right-0 top-[9px] h-1 rounded-full bg-[#f0efed]" />
      {placed.map(({ label, v, color, x, row }) => (
        <div key={label} className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${x}%` }}>
          <span className="w-[3px] rounded-full" style={{ background: color, height: 22 + row * 18 }} />
          <span className="mt-1 whitespace-nowrap text-[11px] font-medium text-[#525252]">{label} {money(v)}</span>
        </div>
      ))}
    </div>
  );
}

export default function ItemEditor() {
  const { id } = useParams();
  const isNew = !id || id === "new";
  const [params] = useSearchParams();
  const relist = params.get("relist") === "1";
  const navigate = useNavigate();
  const refresh = useRefresh();
  const { data: profile } = useProfile();
  const { data: consignors = [] } = useConsignors();
  const { data: item, isLoading, error: loadError } = useQuery({
    queryKey: ["seller-item", id],
    queryFn: () => base44.entities.Item.get(id),
    enabled: !isNew,
  });

  const [form, setForm] = useState(null);
  const [itemId, setItemId] = useState(isNew ? null : id);
  const [status, setStatus] = useState("draft");
  const [saved, setSaved] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null);
  const [uploads, setUploads] = useState(0);
  const [calc, setCalc] = useState(false);
  const [sorted, setSorted] = useState(false);
  const [filled, setFilled] = useState(() => new Set()); // fields filled from a screenshot, outlined until edited
  const dragFrom = useRef(null);

  useEffect(() => {
    if (form) return;
    if (isNew && profile !== undefined) setForm(blank(profile));
    if (!isNew && item) { setForm(fromItem(item, profile)); setStatus(item.status); }
  }, [isNew, item, profile, form]);

  const editable = EDITABLE.includes(status);
  const hasBidsNow = LIVE.includes(status) && (item?.bid_count > 0 || item?.highest_bid > 0);
  const live = LIVE.includes(status) || ["pending_review", "sold"].includes(status);
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setDirty(true); if (filled.has(k)) setFilled((x) => { const n = new Set(x); n.delete(k); return n; }); };
  const hl = (k, base = INPUT) => cn(base, filled.has(k) && "border-[#d97706] ring-2 ring-[#fde68a]");

  // From "Fill from a screenshot": put what was read into the form. Prices only come from clearly labeled fields.
  const fillFromScreenshot = ({ fields: f = {}, sort } = {}) => {
    const next = {};
    const put = (k, v) => { if (v !== null && v !== undefined && v !== "") next[k] = v; };
    put("title", f.title); put("description", f.description); put("dimensions", f.dimensions);
    put("condition_notes", f.condition_notes); put("provenance", f.provenance); put("inventory_number", f.inventory_number);
    put("maker", f.maker || sort?.maker);
    if (sort?.category) { put("category", sort.category); put("subcategory", sort.subcategory); }
    put("period", sort?.period); put("style", sort?.style);
    if (!pricesLocked({ status })) put("reserve_price", f.reserve ? String(f.reserve) : "");
    if (!openingLocked({ status, bid_count: item?.bid_count, highest_bid: item?.highest_bid })) put("opening_bid", f.opening_bid ? String(f.opening_bid) : "");
    setForm((cur) => ({ ...cur, ...next }));
    setFilled(new Set(Object.keys(next)));
    setSorted(!!sort?.category);
    setDirty(true);
  };

  // Drafts save themselves a moment after you stop typing; live lots save when you press Save
  const saveNow = async (f = form) => {
    if (!f) return null;
    const body = payloadOf(f, consignors, status, item);
    if (!itemId) {
      if (!body.title && !body.images.length) return null;
      const me = await base44.auth.me();
      const created = await base44.entities.Item.create({ ...body, status: "draft", seller_email: me.email, seller_name: profile?.display_name || me.full_name || "" });
      setItemId(created.id);
      window.history.replaceState(null, "", `/seller/item/${created.id}`);
      setSaved(new Date()); setDirty(false);
      return created.id;
    }
    // In a lot that's live, locked prices aren't sent at all
    if (pricesLocked({ status })) { delete body.opening_bid; delete body.prisometer_start_price; delete body.reserve_price; delete body.below_reserve_percent; }
    else if (openingLocked({ status, bid_count: item?.bid_count, highest_bid: item?.highest_bid })) delete body.opening_bid;
    await base44.entities.Item.update(itemId, body);
    setSaved(new Date()); setDirty(false);
    return itemId;
  };

  useEffect(() => {
    if (!dirty || !editable || busy) return;
    const t = setTimeout(() => { saveNow().catch((e) => setMsg({ tone: "red", text: e.message })); }, 1200);
    return () => clearTimeout(t);
  }, [form, dirty, editable]); // eslint-disable-line react-hooks/exhaustive-deps

  const n = (k) => num(form?.[k]);
  const open = n("opening_bid"), price = n("prisometer_start_price"), reserve = n("reserve_price");
  const floor = Math.round(reserve * (1 - (Number(form?.below_reserve_percent) || 10) / 100));
  const problem = form ? priceProblem(form) : null;
  const check = !open && !price && !reserve ? "Fill in all three prices." : problem === "Reserve is above the PRI$OMETER price"
    ? "Your reserve is above the PRI$OMETER price, so Make It Mine would sell under your reserve."
    : problem === "Opening bid is above the reserve" ? "The opening bid is above your reserve. Start bidding at or under it."
      : problem === "No room to bid under the PRI$OMETER price" ? "Leave room to bid: the PRI$OMETER price must be above the opening bid."
        : problem ? problem + "." : "Prices are in order: bids can start under your reserve, and the PRI$OMETER price is above both.";
  const problems = form ? publishProblems(form) : [];
  const ready = problems.length === 0;

  const consignor = consignors.find((c) => c.id === form?.consignor_id);
  const commission = num(form?.consignor_commission_percent) || consignor?.default_commission_percent || 0;

  const upload = async (files) => {
    const list = [...files].filter((f) => f.type.startsWith("image/"));
    if (!list.length) return;
    setUploads((u) => u + list.length);
    for (const file of list) {
      try {
        const { file_url } = await base44.integrations.Core.UploadFile({ file });
        setForm((f) => ({ ...f, images: [...f.images, file_url] }));
        setDirty(true);
      } catch (e) { setMsg({ tone: "red", text: `${file.name}: ${e.message}` }); }
      setUploads((u) => u - 1);
    }
  };
  const moveImage = (from, to) => {
    if (to < 0 || to >= form.images.length || from === to) return;
    const imgs = [...form.images]; const [x] = imgs.splice(from, 1); imgs.splice(to, 0, x);
    set("images", imgs);
  };

  const sortFromTitle = async () => {
    if (!form.title.trim() || form.category) return;
    try {
      const r = await ev.request("POST", "/import/classify", { lots: [{ id: "one", title: form.title, text: form.description || "" }] });
      const c = r?.one;
      if (c?.category) {
        setForm((f) => ({ ...f, category: f.category || c.category, subcategory: f.subcategory || c.subcategory || "", period: f.period || c.period || "", style: f.style || c.style || "" }));
        setSorted(true); setDirty(true);
      }
    } catch { /* sorting is a convenience; the seller can pick */ }
  };

  const publish = async () => {
    setBusy("publish"); setMsg(null);
    try {
      const savedId = await saveNow();
      const r = (await base44.functions.invoke("publishItems", { ids: [savedId] })).data;
      if (r.skipped?.length) { setMsg({ tone: "amber", text: r.skipped[0].reason }); setBusy(""); return; }
      await refresh("seller-items");
      navigate(`/seller/inventory?status=${r.scheduled?.length ? "scheduled" : "first_bids"}`);
    } catch (e) { setMsg({ tone: "red", text: e.response?.data?.error || e.message }); setBusy(""); }
  };

  const saveLive = async () => {
    if (hasBidsNow && !window.confirm("This item has bids. Bidders will see exactly what you changed in the title, description, maker, date, condition, dimensions or provenance, and anyone who bid before the change can withdraw their bid for 48 hours. A change in the last 24 hours of a stage extends it so 24 hours remain. Save the changes?")) return;
    setBusy("save"); setMsg(null);
    try { await saveNow(); await refresh("seller-items"); setMsg({ tone: "green", text: "Saved." }); }
    catch (e) { setMsg({ tone: "red", text: e.message }); }
    setBusy("");
  };

  const remove = async () => {
    if (!itemId) { navigate("/seller/inventory"); return; }
    if (!window.confirm(`Delete “${form.title || "this item"}”? This can’t be undone.`)) return;
    try { await base44.entities.Item.delete(itemId); await refresh("seller-items"); navigate("/seller/inventory"); }
    catch (e) { setMsg({ tone: "red", text: e.message }); }
  };

  const savedLabel = useMemo(() => {
    if (busy === "save") return "Saving…";
    if (dirty && editable) return "Saving…";
    if (saved) return `Saved ${saved.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
    return itemId ? "All changes saved" : "Not saved yet";
  }, [saved, dirty, busy, editable, itemId]);

  if (!isNew && isLoading) return <Spinner />;
  if (!isNew && (loadError || item === null)) return <Card className="p-8 text-center text-sm text-[#525252]">This item couldn’t be found. <Link to="/seller/inventory" className="font-semibold underline">Back to inventory</Link></Card>;
  if (!form) return <Spinner />;

  const lockedPrices = pricesLocked({ status });
  // A live lot nobody has bid on can go back to drafts, where its prices can be changed
  const withdraw = async () => {
    if (!window.confirm("Take this item off the site and back to drafts? You can change its prices and publish it again.")) return;
    setBusy("withdraw"); setMsg(null);
    try {
      await base44.entities.Item.update(id, { status: "draft", first_bids_start: null, first_bids_end: null, phase_2_start: null, phase_2_end: null, prisometer_activated_at: null });
      window.location.reload();
    } catch (e) { setMsg({ tone: "red", text: e.message }); setBusy(""); }
  };
  const lockedOpening = openingLocked({ status, bid_count: item?.bid_count, highest_bid: item?.highest_bid });
  const est = item?.estimated_low || item?.estimated_high ? `Your old estimate was ${money(item.estimated_low)}${item.estimated_high ? `–${money(item.estimated_high)}` : ""}.` : null;
  const subs = SUBCATEGORIES[form.category] || [];
  const place = [profile?.city, profile?.state].filter(Boolean).join(", ");
  const timingCheck = editable ? describeTiming(form.timing) : {};
  const scheduling = form.timing.startMode === "date" && form.timing.startAt;
  const publishLabel = busy === "publish" ? "Publishing…" : status === "scheduled" ? "Update schedule" : status === "unsold" || relist ? "Relist" : scheduling ? "Schedule" : "Publish";
  // The side list of sections; a dot marks one that still needs something before publishing
  const sections = [
    { id: "s-photos", label: "Photos", todo: editable && !form.images.length },
    { id: "s-about", label: "About the item", todo: editable && !form.title.trim() },
    { id: "s-price", label: "Prices", todo: editable && !!problem },
    { id: "s-time", label: "Timing", todo: editable && !!timingCheck.error },
    { id: "s-ship", label: "Shipping and pickup" },
    { id: "s-cons", label: "Consignment" },
  ];
  const canPublish = ready && !timingCheck.error && !busy && uploads === 0;

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="m-0 text-[13px] text-[#6b6b6b]"><Link to="/seller/inventory" className="hover:underline">Inventory</Link> / {isNew && !itemId ? "New item" : relist ? "Relist" : "Edit item"}</p>
          <h1 className="m-0 mt-1 truncate text-[30px] font-semibold leading-tight tracking-[-0.02em]">{form.title || "New item"}</h1>
          {item?.ev_id && <p className="m-0 mt-1 text-[13px] text-[#6b6b6b]">Item ID <span className="font-medium text-[#404040]">{item.ev_id}</span>{item.lot_number ? ` · LiveAuctioneers item ${item.lot_number}${item.sale_title ? ` (${item.sale_title})` : ""}` : ""}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {status !== "draft" && <StatusChip status={status} />}
          <span className="text-[13px] text-[#6b6b6b]">{editable ? savedLabel : live && dirty ? "Unsaved changes" : endsLabel({ ...item, status })}</span>
          {itemId && <Btn size="sm" href={`/item/${itemId}`} target="_blank" rel="noreferrer">Preview</Btn>}
          {editable ? <Btn size="sm" variant="red" onClick={publish} disabled={!canPublish}>{publishLabel}</Btn>
            : <Btn size="sm" variant="dark" onClick={saveLive} disabled={!dirty || !!busy}>{busy === "save" ? "Saving…" : "Save changes"}</Btn>}
        </div>
      </header>

      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {hasBidsNow && <Notice>This item has bids. If you change its description, bidders see what changed and can withdraw their bids for 48 hours.</Notice>}
      {status === "pending_review" && <Notice>An offer is waiting on this item. <Link to="/seller/results" className="font-semibold underline">Decide on Results</Link>.</Notice>}

      <SectionJump variant="top" sections={sections} />
      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_600px] flex-col gap-5 [&>[aria-labelledby]]:scroll-mt-16">
          {editable && <ScreenshotFill onFill={fillFromScreenshot} />}
          {/* Photos */}
          <Card className="flex flex-col gap-4 p-6" aria-labelledby="s-photos">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="s-photos" className="m-0 text-base font-semibold">Photos</h2>
              <span className="text-xs text-[#6b6b6b]">Drag to reorder. The first is the cover.</span>
            </div>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {form.images.map((src, k) => (
                <div key={src + k} draggable onDragStart={() => (dragFrom.current = k)} onDragOver={(e) => e.preventDefault()} onDrop={() => { moveImage(dragFrom.current, k); dragFrom.current = null; }}
                  className={cn("group relative aspect-square cursor-grab overflow-hidden rounded-[10px] border bg-[#f5f5f4]", k === 0 ? "col-span-2 row-span-2 border-[#171717]" : "border-[#e7e5e4]")}>
                  <img src={typeof src === "string" ? src : src.url} alt={`Photo ${k + 1}`} className="h-full w-full object-contain" />
                  {k === 0 && <span className="absolute left-2 top-2 rounded-md bg-white/95 px-2 py-0.5 text-[11px] font-semibold">Cover</span>}
                  <div className="absolute right-1.5 top-1.5 flex gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                    {k > 0 && <button type="button" aria-label={`Move photo ${k + 1} earlier`} onClick={() => moveImage(k, k - 1)} className="flex h-7 w-7 items-center justify-center rounded-md bg-white/95 shadow-sm"><ArrowLeft className="h-3.5 w-3.5" /></button>}
                    {k < form.images.length - 1 && <button type="button" aria-label={`Move photo ${k + 1} later`} onClick={() => moveImage(k, k + 1)} className="flex h-7 w-7 items-center justify-center rounded-md bg-white/95 shadow-sm"><ArrowRight className="h-3.5 w-3.5" /></button>}
                    <button type="button" aria-label={`Remove photo ${k + 1}`} onClick={() => set("images", form.images.filter((_, j) => j !== k))} className="flex h-7 w-7 items-center justify-center rounded-md bg-white/95 shadow-sm"><X className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
              ))}
              {Array.from({ length: uploads }).map((_, k) => <div key={`up${k}`} className="flex aspect-square animate-pulse items-center justify-center rounded-[10px] bg-[#f0efed] text-xs text-[#6b6b6b]">Uploading…</div>)}
              <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); upload(e.dataTransfer.files); }}
                className={cn("flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-[#d4d4d4] text-center text-[13px] font-medium text-[#525252] hover:border-[#a3a3a3] focus-within:ring-2 focus-within:ring-[#171717]", form.images.length === 0 && "col-span-3 aspect-auto py-10 sm:col-span-4 lg:col-span-6")}>
                <Plus className="h-5 w-5" aria-hidden="true" /> Add or drop photos
                <input type="file" multiple accept="image/*" className="sr-only" onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
              </label>
            </div>
            <CoverStudio
              cover={typeof form.images[0] === "string" ? form.images[0] : null}
              original={form.cover_original && form.images[0] === form.cover_studio ? form.cover_original : null}
              onUse={(url) => { setForm((f) => ({ ...f, cover_original: f.images[0], cover_studio: url, images: [url, ...f.images.slice(1)] })); setDirty(true); }}
              onRestore={() => { setForm((f) => ({ ...f, images: [f.cover_original, ...f.images.slice(1)], cover_original: "", cover_studio: "" })); setDirty(true); }}
            />
          </Card>

          {/* About */}
          <Card className="flex flex-col gap-4 p-6" aria-labelledby="s-about">
            <h2 id="s-about" className="m-0 text-base font-semibold">About the item</h2>
            <Field label="Title"><input className={hl("title")} value={form.title} onChange={(e) => set("title", e.target.value)} onBlur={sortFromTitle} placeholder="Art Deco Bronze Panther Sculpture" /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Category">
                <select className={hl("category")} value={form.category} onChange={(e) => { set("category", e.target.value); set("subcategory", ""); setSorted(false); }}>
                  <option value="">Choose…</option>
                  {MAIN_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </Field>
              <Field label="Subcategory">
                <select className={hl("subcategory")} value={form.subcategory} onChange={(e) => set("subcategory", e.target.value)} disabled={!subs.length}>
                  <option value="">Choose…</option>
                  {subs.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
            </div>
            {sorted && <p className="-mt-2 m-0 text-xs text-[#6b6b6b]">Sorted from your title. Change it if it’s wrong.</p>}
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Maker or artist" optional><input className={hl("maker")} value={form.maker} onChange={(e) => set("maker", e.target.value)} /></Field>
              <Field label="Period" optional>
                <select className={hl("period")} value={form.period} onChange={(e) => set("period", e.target.value)}>
                  <option value="">Choose…</option>
                  {PERIODS.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </Field>
              <Field label="Style" optional><input className={hl("style")} value={form.style} onChange={(e) => set("style", e.target.value)} placeholder="Art Deco" /></Field>
            </div>
            <Field label="Description"><textarea className={hl("description", TEXTAREA)} rows={5} value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="What it is, who made it, marks and signatures, what makes it special." /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Dimensions" optional>
                <div className="flex gap-2">
                  <input className={hl("dimensions")} value={form.dimensions} onChange={(e) => set("dimensions", e.target.value)} placeholder="9 x 22 x 5 in. (22.9 x 55.9 x 12.7 cm.)" />
                  <button type="button" onClick={() => setCalc(true)} className="h-10 shrink-0 rounded-[10px] border border-[#d4d4d4] bg-white px-3 text-[13px] font-medium hover:bg-[#fafaf9]">Calculator</button>
                </div>
              </Field>
              <DimensionsCalculator open={calc} onClose={() => setCalc(false)} onUse={(text) => set("dimensions", text)} />
              <Field label="Condition" optional>
                <select className={INPUT} value={form.condition} onChange={(e) => set("condition", e.target.value)}>
                  <option value="">Choose…</option>
                  {CONDITIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Condition report" optional><textarea className={hl("condition_notes", TEXTAREA)} rows={2} value={form.condition_notes} onChange={(e) => set("condition_notes", e.target.value)} placeholder="Wear, repairs, chips, losses" /></Field>
            <Field label="Provenance" optional><input className={hl("provenance")} value={form.provenance} onChange={(e) => set("provenance", e.target.value)} placeholder="Where it came from" /></Field>
            <Field label="Your inventory number" optional hint="For your own records. Buyers and invoices show only the Everything Valuable item ID."><input className={hl("inventory_number")} value={form.inventory_number || ""} onChange={(e) => set("inventory_number", e.target.value)} placeholder="e.g. CH-2291" /></Field>
          </Card>

          {/* Prices */}
          <Card className="flex flex-col gap-4 p-6" aria-labelledby="s-price">
            <div>
              <h2 id="s-price" className="m-0 text-base font-semibold">Prices</h2>
              <p className="m-0 mt-1 text-[13px] text-[#6b6b6b]">{lockedPrices ? (hasBidsNow ? "Prices are locked once an item is live, and this item has bids, so it can't be withdrawn." : "Prices are locked once an item is live. To change them, withdraw the item to drafts and publish it again.") : `You set all three.${est ? " " + est : ""}`}</p>
              {lockedPrices && LIVE.includes(status) && !hasBidsNow && (
                <button type="button" disabled={!!busy} onClick={withdraw} className="mt-2 inline-flex h-8 items-center rounded-lg border border-[#d4d4d4] bg-white px-3 text-[13px] font-medium hover:bg-[#fafaf9] disabled:opacity-50">
                  {busy === "withdraw" ? "Withdrawing…" : "Withdraw to drafts"}
                </button>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Opening bid" hint={lockedOpening && !lockedPrices ? "Locked: this item has bids." : "Where bidding starts. Buyers see it."}>
                <input className={hl("opening_bid")} inputMode="numeric" placeholder="$" disabled={lockedOpening} value={form.opening_bid} onChange={(e) => set("opening_bid", e.target.value.replace(/[^0-9.,]/g, ""))} />
              </Field>
              <Field label="PRI$OMETER price" hint="Your asking price. Make It Mine buys at it.">
                <input className={INPUT} inputMode="numeric" placeholder="$" disabled={lockedPrices} value={form.prisometer_start_price} onChange={(e) => set("prisometer_start_price", e.target.value.replace(/[^0-9.,]/g, ""))} />
              </Field>
              <Field label="Reserve" hint="The least you’ll take. Never shown.">
                <input className={hl("reserve_price")} inputMode="numeric" placeholder="$" disabled={lockedPrices} value={form.reserve_price} onChange={(e) => set("reserve_price", e.target.value.replace(/[^0-9.,]/g, ""))} />
              </Field>
            </div>
            {(open > 0 || price > 0 || reserve > 0) && (
              <div className="rounded-[10px] bg-[#fafaf9] px-4 pb-3 pt-3">
                <Ladder open={open} price={price} reserve={reserve} floor={reserve ? floor : 0} />
                <p className={cn("m-0 mt-3 text-[13px] font-medium", problem ? "text-[#8a4207]" : "text-[#1d6b3d]")} role="status">{check}</p>
              </div>
            )}
            <Field label="How far under the reserve the price can go" className="max-w-md">
              <select className={INPUT} disabled={lockedPrices} value={form.below_reserve_percent} onChange={(e) => set("below_reserve_percent", Number(e.target.value))}>
                {[10, 15, 20].map((p) => <option key={p} value={p}>{p}%{reserve ? ` (offers down to ${money(Math.round(reserve * (1 - p / 100)))} come to you)` : ""}</option>)}
              </select>
            </Field>
          </Card>

          {/* Timing */}
          <Card className="flex flex-col gap-4 p-6" aria-labelledby="s-time">
            <h2 id="s-time" className="m-0 text-base font-semibold">Timing</h2>
            {editable || status === "first_bids" ? (
              <TimingFields
                mode={editable ? "plan" : "live"}
                value={form.timing}
                onChange={(t) => set("timing", t)}
                liveEnd={form.liveEnd}
                onLiveEnd={(v) => set("liveEnd", v)}
                hasBids={item?.bid_count > 0 || item?.highest_bid > 0}
              />
            ) : (
              <p className="m-0 text-sm text-[#525252]">{status === "buy_now" ? `Make It Mine is open${item?.phase_2_end ? ` until ${new Date(item.phase_2_end).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : ""}, then the PRI$OMETER runs for about ${daysLabel(form.timing.p3Days)}.` : "The dates are set: this item is past its preview."}</p>
            )}
          </Card>

          {/* Shipping */}
          <Card className="flex flex-col gap-4 p-6" aria-labelledby="s-ship">
            <h2 id="s-ship" className="m-0 text-base font-semibold">Shipping and pickup</h2>
            <p className="m-0 text-sm text-[#404040]">{shippingSummary(profile, place)} <Link to="/seller/account#shipping" className="text-[#171717] underline underline-offset-2">Change in Account</Link></p>
            <Field label="Note about this item" optional hint="Shown with your shipping and pickup details on this item only."><input className={INPUT} value={form.shipping_notes} onChange={(e) => set("shipping_notes", e.target.value)} placeholder="Heavy: needs two people or a crate." /></Field>
          </Card>

          {/* Consignment */}
          <Card className="flex flex-col gap-4 p-6" aria-labelledby="s-cons">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="s-cons" className="m-0 text-base font-semibold">Consignment</h2>
              <span className="text-xs text-[#6b6b6b]">Only if you’re selling for someone</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Consignor">
                <select className={INPUT} value={form.consignor_id || ""} onChange={(e) => { const c = consignors.find((x) => x.id === e.target.value); set("consignor_id", e.target.value); set("consignor_commission_percent", c?.default_commission_percent ?? ""); }}>
                  <option value="">None, it’s mine</option>
                  {consignors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              {consignor && <Field label="Your commission"><input className={INPUT} inputMode="numeric" value={form.consignor_commission_percent} onChange={(e) => set("consignor_commission_percent", e.target.value.replace(/[^0-9.]/g, ""))} placeholder="25" /></Field>}
            </div>
            {consignors.length === 0 && <p className="m-0 text-[13px] text-[#6b6b6b]">Add consignors on the <Link to="/seller/consignment" className="font-medium underline">Consignment</Link> screen to pick them here.</p>}
            {consignor && price > 0 && <p className="m-0 text-[13px] text-[#525252]">At the PRI$OMETER price, {consignor.name} would get <strong>{money(Math.round(price * (1 - commission / 100)))}</strong>.</p>}
          </Card>

          {itemId && ["draft", "unsold", "scheduled"].includes(status) && (
            <div><button type="button" onClick={remove} className="text-[13px] font-medium text-[#b4091a] hover:underline">Delete this item</button></div>
          )}
        </div>

        <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-5 lg:sticky lg:top-6">
          <SectionJump sections={sections} />
          <Card className="flex flex-col gap-3 p-5">
            <h2 className="m-0 text-sm font-semibold">How buyers see it</h2>
            <div className="overflow-hidden rounded-[12px] border border-[#e7e5e4]">
              <div className="relative aspect-square bg-[#f3f3f2]">
                {form.images[0] && <img src={typeof form.images[0] === "string" ? form.images[0] : form.images[0].url} alt="" className="h-full w-full object-contain" />}
              </div>
              <div className="flex flex-col gap-1.5 p-3">
                <p className="m-0 truncate text-sm font-semibold">{form.title || "Your title"}</p>
                <div className="flex items-center justify-between gap-2 text-xs text-[#6b6b6b]">
                  <span>{place || "Your city"}</span>
                  <StatusChip status={LIVE.includes(status) ? status : "first_bids"} />
                </div>
                <div className="mt-1 flex items-end justify-between">
                  <span className="flex flex-col"><span className="text-[11px] text-[#6b6b6b]">Opening bid</span><span className="text-lg font-semibold tabular-nums">{money(open) || "$—"}</span></span>
                  <span className="text-xs text-[#6b6b6b]">{form.timing.previewMode === "date" ? "Until a date" : daysLabel(form.timing.previewDays)}</span>
                </div>
              </div>
            </div>
            <p className="m-0 text-xs text-[#6b6b6b]">Item cards show your city and state, never your name.</p>
          </Card>

          {editable && (
            <Card className="flex flex-col gap-3 p-5">
              <h2 className="m-0 text-sm font-semibold">Ready to publish</h2>
              <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
                {[
                  [form.images.length > 0, form.images.length ? `${form.images.length} ${form.images.length === 1 ? "photo" : "photos"}` : "At least one photo"],
                  [!!form.title.trim(), "Title"],
                  [!!form.category, "Category", true],
                  [!!form.description?.trim(), "Description", true],
                  [!problem, problem ? problem : "Prices in order"],
                  [!timingCheck.error, timingCheck.error || "Timing"],
                ].map(([ok, label, soft]) => (
                  <li key={label} className="flex items-center gap-2">
                    <span aria-hidden="true" className={cn("flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold", ok ? "bg-[#e9f6ee] text-[#1d6b3d]" : soft ? "bg-[#f5f5f4] text-[#a3a3a3]" : "bg-[#fff1e0] text-[#b45309]")}>{ok ? "✓" : soft ? "·" : "!"}</span>
                    <span className={ok ? "" : soft ? "text-[#6b6b6b]" : "text-[#8a4207]"}>{label}{!ok && soft ? " (recommended)" : ""}</span>
                  </li>
                ))}
              </ul>
              <Btn variant="red" onClick={publish} disabled={!canPublish}>{publishLabel}</Btn>
              <p className="m-0 text-xs text-[#6b6b6b]">{scheduling ? "Starts its 1stBid$ Preview on the date you set." : "Goes live in the 1stBid$ Preview as soon as you publish."}</p>
            </Card>
          )}
          {!editable && item && (
            <Card className="flex flex-col gap-2 p-5 text-sm">
              <h2 className="m-0 text-sm font-semibold">On the site</h2>
              <dl className="m-0 grid grid-cols-[1fr_auto] gap-y-1.5">
                <dt className="text-[#525252]">High bid</dt><dd className="m-0 font-semibold tabular-nums">{item.highest_bid > 0 ? money(item.highest_bid) : "None"}</dd>
                <dt className="text-[#525252]">Bids</dt><dd className="m-0 tabular-nums">{item.bid_count || 0}</dd>
                <dt className="text-[#525252]">Saves</dt><dd className="m-0 tabular-nums">{item.watcher_count || 0}</dd>
                <dt className="text-[#525252]">Views</dt><dd className="m-0 tabular-nums">{item.view_count || 0}</dd>
              </dl>
              <a href={`/item/${item.id}`} target="_blank" rel="noreferrer" className="mt-1 text-[13px] font-semibold underline-offset-2 hover:underline">Open the item page</a>
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
