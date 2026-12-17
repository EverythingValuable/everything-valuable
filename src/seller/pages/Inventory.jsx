import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MoreHorizontal, Search } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { cn } from "@/lib/utils";
import { gridKeyDown, selectOnFocus } from "@/lib/gridNav";
import { MAIN_CATEGORIES, CATEGORY_LABELS } from "@/lib/categoryConfig";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Btn, Card, Empty, Notice, PageHeader, Pills, PriceInput, Spinner, StatusChip, Thumb } from "../ui";
import { useItems, useRefresh } from "../data";
import { LIVE, STATUS_TABS, endsLabel, howSold, inBatches, money, num, openingLocked, priceProblem, pricesLocked, publishProblems, itemNo } from "../lib";
import BulkDialog from "../components/BulkDialog";
import ReservesPanel from "../components/ReservesPanel";

const PAGE = 50;
const FIELDS = [["opening_bid", "Opening bid"], ["prisometer_start_price", "PRI$OMETER price"], ["reserve_price", "Reserve"]];

// What a row says under its title: a problem in amber, or a plain fact
function rowNote(item) {
  if (item.status === "pending_review") return { warn: true, text: `Offer of ${money(item.pending_offer_amount || item.highest_bid)} waits for you` };
  if (item.status === "sold") return { text: `Sold through ${howSold(item)}` };
  if (["buy_now", "prisometer"].includes(item.status)) return { text: "Prices lock once Make It Mine opens" };
  if (item.status === "draft" || item.status === "unsold") {
    const p = publishProblems(item);
    if (p.length) return { warn: true, text: p.join(" · ") };
  } else {
    const p = priceProblem(item);
    if (p) return { warn: true, text: p };
  }
  if (openingLocked(item) && item.status === "first_bids") return { text: "Opening bid locked: it has bids" };
  return null;
}

export default function Inventory() {
  const { data: items = [], isLoading } = useItems();
  const refresh = useRefresh();
  const [params, setParams] = useSearchParams();
  const [sale, setSale] = useState(params.get("sale") || "all");
  const [tab, setTab] = useState(params.get("status") || "all");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [attention, setAttention] = useState(params.get("attention") === "1");
  const [selected, setSelected] = useState(new Set());
  const [edits, setEdits] = useState({});
  const [shown, setShown] = useState(PAGE);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);
  const [bulk, setBulk] = useState(null);
  const [showReserves, setShowReserves] = useState(false);
  const attentionIds = useRef(null);

  // The "needs attention" list is fixed when you turn it on, so rows don't vanish while you type a fix
  useEffect(() => {
    attentionIds.current = attention ? new Set(items.filter((i) => rowNote(i)?.warn).map((i) => i.id)) : null;
  }, [attention, items.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setShown(PAGE); setSelected(new Set()); }, [sale, tab, q, cat, attention]);
  useEffect(() => {
    const next = new URLSearchParams();
    if (sale !== "all") next.set("sale", sale);
    if (tab !== "all") next.set("status", tab);
    if (attention) next.set("attention", "1");
    setParams(next, { replace: true });
  }, [sale, tab, attention]); // eslint-disable-line react-hooks/exhaustive-deps

  const sales = useMemo(() => {
    const m = new Map();
    for (const i of items) if (i.sale_ref) m.set(i.sale_ref, { ref: i.sale_ref, title: i.sale_title || "Sale", count: (m.get(i.sale_ref)?.count || 0) + 1 });
    return [...m.values()];
  }, [items]);
  const singles = items.filter((i) => !i.sale_ref).length;
  const activeSale = sale === "single" ? (singles ? "single" : "all") : sales.some((s) => s.ref === sale) ? sale : "all";

  const inSale = items.filter((i) => activeSale === "all" || (activeSale === "single" ? !i.sale_ref : i.sale_ref === activeSale));
  const countFor = (key) => key === "all" ? inSale.length : key === "live" ? inSale.filter((i) => LIVE.includes(i.status)).length : inSale.filter((i) => i.status === key).length;
  const tabs = [["all", "All"], ["live", "Live"], ...STATUS_TABS.slice(1)].filter(([k]) => k === "all" || k === tab || countFor(k) > 0);

  const needle = q.trim().toLowerCase();
  const merged = (i) => (edits[i.id] ? { ...i, ...edits[i.id] } : i);
  const rows = inSale
    .filter((i) => tab === "all" || (tab === "live" ? LIVE.includes(i.status) : i.status === tab))
    .filter((i) => !cat || i.category === cat)
    .filter((i) => !needle || [i.title, i.maker, i.ev_id, i.lot_number, i.inventory_number, i.consignor_name].some((v) => String(v || "").toLowerCase().includes(needle)))
    .filter((i) => !attention || attentionIds.current?.has(i.id) || rowNote(merged(i))?.warn);
  const attentionCount = inSale.filter((i) => rowNote(i)?.warn).length;
  const visible = rows.slice(0, shown);
  const changed = Object.keys(edits).filter((id) => items.some((i) => i.id === id));

  const setPrice = (item, field, value) => setEdits((e) => ({ ...e, [item.id]: { ...(e[item.id] || {}), [field]: value } }));
  const valueOf = (item, field) => edits[item.id]?.[field] ?? (item[field] ? Number(item[field]).toLocaleString("en-US") : "");

  const save = async () => {
    setSaving(true); setMsg(null);
    const failed = [];
    for (const id of changed) {
      const patch = Object.fromEntries(Object.entries(edits[id]).map(([k, v]) => [k, num(v) || null]));
      try { await base44.entities.Item.update(id, patch); } catch (e) { failed.push({ id, text: `${items.find((i) => i.id === id)?.title}: ${e.message}` }); }
    }
    setEdits((e) => Object.fromEntries(Object.entries(e).filter(([id]) => failed.some((f) => f.id === id))));
    await refresh("seller-items");
    setSaving(false);
    const ok = changed.length - failed.length;
    setMsg(failed.length ? { tone: "red", text: `Saved ${ok}. Couldn’t save ${failed.length}: ${failed[0].text}` } : { tone: "green", text: `Saved ${ok} ${ok === 1 ? "lot" : "lots"}.` });
  };

  const toggle = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allOn = visible.length > 0 && visible.every((i) => selected.has(i.id));
  const chosen = items.filter((i) => selected.has(i.id));
  const publishable = chosen.filter((i) => ["draft", "unsold"].includes(i.status));

  // Lots the seller can delete: not live yet, didn't sell, or live with nobody bidding
  const deletable = (i) => ["draft", "scheduled", "unsold", "declined"].includes(i.status) || (LIVE.includes(i.status) && !(i.bid_count > 0) && !(i.highest_bid > 0));
  const [working, setWorking] = useState("");

  const act = async (kind, list) => {
    setMsg(null);
    const ids = list.map((i) => i.id);
    try {
      if (kind === "publish") {
        const r = await inBatches(base44.functions.invoke, "publishItems", ids, {}, 20, (d, t) => setWorking(`Publishing ${d} of ${t}…`));
        const sk = r.skipped;
        setMsg({ tone: sk.length ? "amber" : "green", text: `${r.published.length} published${r.scheduled.length ? `, ${r.scheduled.length} scheduled` : ""}.${sk.length ? ` ${sk.length} not ready: ${sk[0].title || "a lot"} (${sk[0].reason}).` : ""}` });
      }
      if (kind === "delete") {
        const r = await inBatches(base44.functions.invoke, "deleteItems", ids, {}, 20, (d, t) => setWorking(`Deleting ${d} of ${t}…`));
        setMsg({ tone: r.kept.length ? "amber" : "green", text: `${r.deleted} deleted.${r.kept.length ? ` ${r.kept.length} kept: ${r.kept[0].title} (${r.kept[0].reason}).` : ""}` });
      }
      if (kind === "withdraw") {
        let ok = 0; const bad = [];
        for (const i of list) {
          try {
            await base44.entities.Item.update(i.id, { status: "draft", first_bids_start: null, first_bids_end: null, phase_2_start: null, phase_2_end: null, prisometer_activated_at: null });
            ok++;
          } catch (e) { bad.push(e.message); }
        }
        setMsg({ tone: bad.length ? "amber" : "green", text: `${ok} back to drafts.${bad.length ? ` ${bad.length} kept: ${bad[0]}` : ""}` });
      }
    } catch (e) { setMsg({ tone: "red", text: e.response?.data?.error || e.message }); }
    setWorking("");
    setSelected(new Set());
    refresh("seller-items");
  };

  const confirmDelete = (list) => {
    const can = list.filter(deletable);
    const keep = list.length - can.length;
    if (!can.length) { setMsg({ tone: "amber", text: "None of these can be deleted: they have bids or have sold." }); return; }
    const head = can.length === 1 ? `Delete “${can[0].title}”?` : `Delete ${can.length} lots?`;
    if (window.confirm(`${head} This can’t be undone.${keep ? ` ${keep} with bids or a sale will stay.` : ""}`)) act("delete", can);
  };

  if (isLoading) return <Spinner />;

  return (
    <>
      <PageHeader title="Inventory" actions={<><Btn to="/seller/import?from=sheet">Bulk upload</Btn><Btn to="/seller/add" variant="dark">Add items</Btn></>} />

      {items.length === 0 ? (
        <Card><Empty title="Nothing here yet" text="Add one item, bring over the unsold lots from a past sale, or upload a spreadsheet." action={<Btn to="/seller/add" variant="red">Add items</Btn>} /></Card>
      ) : (
        <>
          {(sales.length > 0) && (
            <div className="flex flex-wrap items-center gap-3">
              <Pills label="Sale" value={activeSale} onChange={setSale}
                options={[["all", "All lots", items.length], ...sales.map((s) => [s.ref, s.title, s.count]), ...(singles ? [["single", "Single listings", singles]] : [])]} />
              {activeSale !== "all" && activeSale !== "single" && (
                <button type="button" onClick={() => setShowReserves((v) => !v)} className="ml-auto text-[13px] font-medium text-[#525252] underline-offset-2 hover:underline">
                  {showReserves ? "Close reserves" : "Add reserves from your records"}
                </button>
              )}
            </div>
          )}
          {showReserves && activeSale !== "all" && activeSale !== "single" && (
            <ReservesPanel saleRef={activeSale} saleTitle={sales.find((s) => s.ref === activeSale)?.title} onDone={() => { setShowReserves(false); refresh("seller-items"); }} onClose={() => setShowReserves(false)} />
          )}

          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

          <Card className="overflow-hidden">
            <nav aria-label="Status" className="flex gap-6 overflow-x-auto border-b border-[#e7e5e4] px-5">
              {tabs.map(([k, label]) => (
                <button key={k} type="button" onClick={() => setTab(k)} aria-current={tab === k ? "true" : undefined}
                  className={cn("h-12 shrink-0 whitespace-nowrap border-b-2 text-sm", tab === k ? "border-[#171717] font-semibold text-[#171717]" : "border-transparent font-medium text-[#525252] hover:text-[#171717]")}>
                  {label} <span className="font-normal text-[#6b6b6b]">{countFor(k)}</span>
                </button>
              ))}
            </nav>

            <div className="flex flex-wrap items-center gap-2.5 px-5 py-3.5">
              <label className="flex h-[38px] min-w-0 flex-[1_1_260px] items-center gap-2 rounded-[10px] border border-[#e7e5e4] px-3 text-sm text-[#6b6b6b] focus-within:ring-2 focus-within:ring-[#171717]">
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, item ID, maker, your inventory number" aria-label="Search inventory" className="min-w-0 flex-1 border-0 bg-transparent text-[#171717] outline-none" />
              </label>
              <select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)} className="h-[38px] rounded-[10px] border border-[#e7e5e4] bg-white px-2.5 text-sm">
                <option value="">All categories</option>
                {MAIN_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
              {(attentionCount > 0 || attention) && (
                <label className="flex h-[38px] cursor-pointer items-center gap-2 rounded-[10px] border border-[#f3d9b5] bg-[#fff8ef] px-3 text-[13px] text-[#8a4207]">
                  <input type="checkbox" checked={attention} onChange={(e) => setAttention(e.target.checked)} /> Needs attention ({attentionCount})
                </label>
              )}
            </div>

            {selected.size > 0 && (
              <div className="flex flex-wrap items-center gap-2 bg-[#171717] px-5 py-2.5 text-[13px] text-white">
                <strong className="mr-1 font-semibold">{selected.size} selected</strong>
                {allOn && rows.length > selected.size && <button type="button" onClick={() => setSelected(new Set(rows.map((i) => i.id)))} className="mr-1 font-semibold text-white underline underline-offset-2">Select all {rows.length}</button>}
                {publishable.length > 0 && <Btn size="xs" variant="red" disabled={!!working} onClick={() => act("publish", publishable)}>Publish {publishable.length}</Btn>}
                <Btn size="xs" variant="darkOutline" onClick={() => setBulk("timing")}>Change timing</Btn>
                <Btn size="xs" variant="darkOutline" onClick={() => setBulk("sale")}>Move to a sale</Btn>
                <Btn size="xs" variant="darkOutline" onClick={() => setBulk("consignor")}>Assign consignor</Btn>
                {chosen.some((i) => LIVE.includes(i.status) || ["scheduled", "unsold"].includes(i.status)) && <Btn size="xs" variant="darkOutline" onClick={() => act("withdraw", chosen.filter((i) => LIVE.includes(i.status) || ["scheduled", "unsold"].includes(i.status)))}>Withdraw</Btn>}
                {chosen.some(deletable) && <Btn size="xs" variant="darkOutline" disabled={!!working} onClick={() => confirmDelete(chosen)}>Delete {chosen.filter(deletable).length}</Btn>}
                {working && <span className="text-[#d4d4d4]">{working}</span>}
                <button type="button" onClick={() => setSelected(new Set())} className="ml-1 text-[#a3a3a3] hover:text-white">Clear</button>
                <span className="ml-auto hidden text-[#a3a3a3] xl:inline">Prices are edited right in the table: Tab moves across, Enter moves down</span>
              </div>
            )}

            {rows.length === 0 ? (
              <Empty title="No lots match" text="Try another status, sale or search." />
            ) : (
              <div className="overflow-x-auto" data-grid>
                <table className="w-full min-w-[1060px] text-sm">
                  <thead>
                    <tr className="border-y border-[#f0efed] bg-[#fafaf9] text-left text-xs text-[#6b6b6b]">
                      <th scope="col" className="w-10 px-4 py-3"><input type="checkbox" aria-label="Select all shown" checked={allOn} onChange={() => setSelected(allOn ? new Set() : new Set(visible.map((i) => i.id)))} /></th>
                      <th scope="col" className="px-3 py-3 font-semibold">Lot</th>
                      <th scope="col" className="w-[140px] px-3 py-3 font-semibold">Status</th>
                      {FIELDS.map(([f, l]) => <th key={f} scope="col" className="w-[112px] px-3 py-3 text-right font-semibold">{l === "PRI$OMETER price" ? "PRI$OMETER" : l}</th>)}
                      <th scope="col" className="w-[96px] px-3 py-3 text-right font-semibold">High bid</th>
                      <th scope="col" className="w-[90px] px-3 py-3 text-right font-semibold">Ends</th>
                      <th scope="col" className="w-12 px-2 py-3"><span className="sr-only">More</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((item) => {
                      const cur = merged(item);
                      const note = rowNote(cur);
                      const sub = [itemNo(item), CATEGORY_LABELS[item.category], item.sale_title || (item.sale_ref ? null : "Single listing")].filter(Boolean).join(" · ");
                      const isEdited = !!edits[item.id];
                      return (
                        <tr key={item.id} className={cn("border-b border-[#f0efed]", selected.has(item.id) ? "bg-[#fafaf9]" : note?.warn ? "bg-[#fffcf7]" : "")}>
                          <td className="px-4 py-3"><input type="checkbox" checked={selected.has(item.id)} onChange={() => toggle(item.id)} aria-label={`Select ${item.title}`} /></td>
                          <th scope="row" className="px-3 py-3 text-left font-normal">
                            <div className="flex items-center gap-3">
                              <Thumb item={item} />
                              <span className="min-w-0">
                                <Link to={`/seller/item/${item.id}`} className="block truncate font-medium text-[#171717] hover:underline">{item.title || "Untitled"}</Link>
                                <span className={cn("mt-0.5 block truncate text-xs", note?.warn ? "text-[#8a4207]" : "text-[#6b6b6b]")}>{note ? [itemNo(item), note.text].filter(Boolean).join(" · ") : sub}</span>
                              </span>
                            </div>
                          </th>
                          <td className="px-3 py-3"><StatusChip status={item.status} /></td>
                          {FIELDS.map(([f, l]) => {
                            const locked = f === "opening_bid" ? openingLocked(item) : pricesLocked(item);
                            if (locked) return <td key={f} className="px-3 py-3 text-right tabular-nums text-[#6b6b6b]">{money(item[f]) || "—"}</td>;
                            return (
                              <td key={f} className="px-3 py-2 text-right">
                                <PriceInput label={`${l}, ${item.title}`} data-col={f} value={valueOf(item, f)} onChange={(v) => setPrice(item, f, v)}
                                  onKeyDown={gridKeyDown} onFocus={selectOnFocus} warn={isEdited && edits[item.id]?.[f] !== undefined} />
                              </td>
                            );
                          })}
                          <td className={cn("px-3 py-3 text-right tabular-nums", item.highest_bid > 0 ? "font-semibold" : "text-[#6b6b6b]")}>{item.highest_bid > 0 ? money(item.highest_bid) : "None"}</td>
                          <td className="px-3 py-3 text-right text-[13px]">
                            {item.status === "pending_review" ? <Link to="/seller/results" className="font-semibold text-[#171717] hover:underline">Decide</Link>
                              : item.status === "sold" ? <Link to="/seller/results#sold" className="font-semibold text-[#171717] hover:underline">Invoice</Link>
                                : <span className="text-[#6b6b6b]">{endsLabel(item)}</span>}
                          </td>
                          <td className="px-2 py-3">
                            <RowMenu item={item} onPublish={() => act("publish", [item])} onWithdraw={() => act("withdraw", [item])} onDelete={() => confirmDelete([item])} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 border-t border-[#e7e5e4] bg-[#fafaf9] px-5 py-3.5">
              <span className="text-[13px] text-[#525252]">Showing {visible.length} of {rows.length}</span>
              {rows.length > visible.length && <Btn size="sm" onClick={() => setShown((s) => s + PAGE)}>Show {Math.min(PAGE, rows.length - visible.length)} more</Btn>}
              {changed.length > 0 && (
                <>
                  <span className="ml-auto text-[13px] text-[#8a4207]">{changed.length} unsaved price {changed.length === 1 ? "change" : "changes"}</span>
                  <Btn size="sm" onClick={() => setEdits({})} disabled={saving}>Discard</Btn>
                  <Btn size="sm" variant="dark" onClick={save} disabled={saving}>{saving ? "Saving…" : `Save ${changed.length} ${changed.length === 1 ? "change" : "changes"}`}</Btn>
                </>
              )}
            </div>
          </Card>
        </>
      )}

      {bulk && <BulkDialog kind={bulk} items={chosen} sales={sales} onClose={() => setBulk(null)} onDone={(text) => { setBulk(null); setSelected(new Set()); setMsg({ tone: "green", text }); refresh("seller-items"); }} />}
    </>
  );
}

function RowMenu({ item, onPublish, onWithdraw, onDelete }) {
  const canWithdraw = (LIVE.includes(item.status) && !(item.bid_count > 0)) || ["scheduled", "unsold"].includes(item.status);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={`More for ${item.title}`} className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6b6b6b] hover:bg-[#f5f5f4]"><MoreHorizontal className="h-4 w-4" /></button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem asChild><Link to={`/seller/item/${item.id}`}>Edit</Link></DropdownMenuItem>
        {item.status !== "draft" && <DropdownMenuItem asChild><a href={`/item/${item.id}`} target="_blank" rel="noreferrer">View on the site</a></DropdownMenuItem>}
        {["draft", "unsold"].includes(item.status) && <DropdownMenuItem onSelect={onPublish}>{item.status === "unsold" ? "Relist" : "Publish"}</DropdownMenuItem>}
        {canWithdraw && <DropdownMenuItem onSelect={onWithdraw}>Withdraw to drafts</DropdownMenuItem>}
        {(["draft", "unsold", "scheduled", "declined"].includes(item.status) || (LIVE.includes(item.status) && !(item.bid_count > 0) && !(item.highest_bid > 0))) && (<><DropdownMenuSeparator /><DropdownMenuItem onSelect={onDelete} className="text-[#b4091a]">Delete</DropdownMenuItem></>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
