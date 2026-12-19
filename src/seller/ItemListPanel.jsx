// The middle column on an item's page: every item in a short list, so you can move from one to the next
// without going back to Inventory. It keeps its search and filter while you move between items.
import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useItems } from "./data";
import { LIVE, STATUS, itemNo, priceProblem, publishProblems } from "./lib";
import { Thumb } from "./ui";

const FILTERS = [["all", "All"], ["live", "Live"], ["draft", "Drafts"], ["sold", "Sold"], ["attention", "Needs attention"]];
const SHOW = 80;

const needs = (i) => i.status === "pending_review"
  || (["draft", "unsold"].includes(i.status) ? publishProblems(i).length > 0 : (LIVE.includes(i.status) || i.status === "scheduled") && !!priceProblem(i));

export default function ItemListPanel({ activeId }) {
  const { data: items = [], isLoading } = useItems();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [shown, setShown] = useState(SHOW);
  const active = useRef(null);

  useEffect(() => { setShown(SHOW); }, [q, filter]);
  // Bring the open item into view when the page first shows it
  useEffect(() => { active.current?.scrollIntoView({ block: "nearest" }); }, [activeId, isLoading]);

  const needle = q.trim().toLowerCase();
  const rows = items
    .filter((i) => filter === "all" || (filter === "live" ? LIVE.includes(i.status) : filter === "attention" ? needs(i) : i.status === filter))
    .filter((i) => !needle || [i.title, i.maker, i.ev_id, i.lot_number, i.inventory_number].some((v) => String(v || "").toLowerCase().includes(needle)));
  // The open item always shows, even past the first page of the list
  const at = rows.findIndex((i) => i.id === activeId);
  const visible = rows.slice(0, Math.max(shown, at + 1));

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-4">
        <h2 className="m-0 text-sm font-semibold">Items <span className="font-normal text-[#8a8780]">{rows.length}</span></h2>
        <Link to="/seller/item/new" className="flex h-7 items-center gap-1 rounded-full border border-[#e4e1d8] bg-white px-2.5 text-xs font-medium text-[#171717] no-underline hover:bg-[#faf9f6]">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" /> New
        </Link>
      </div>
      <div className="flex flex-col gap-2 px-3 pb-2">
        <label className="flex h-9 items-center gap-2 rounded-full border border-[#e4e1d8] bg-white px-3 text-[13px] text-[#8a8780] focus-within:border-[#171717]">
          <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items" aria-label="Search items" className="min-w-0 flex-1 border-0 bg-transparent text-[#171717] outline-none placeholder:text-[#a3a09a]" />
        </label>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Show" className="h-8 rounded-lg border border-[#e4e1d8] bg-white px-2 text-[13px] text-[#404040]">
          {FILTERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      <ul className="m-0 min-h-0 flex-1 list-none overflow-y-auto px-2 pb-4">
        {visible.map((i) => {
          const on = i.id === activeId;
          const warn = needs(i);
          return (
            <li key={i.id}>
              <Link ref={on ? active : null} to={`/seller/item/${i.id}`} aria-current={on ? "page" : undefined}
                className={cn("flex items-center gap-2.5 rounded-[10px] px-2 py-2 no-underline", on ? "bg-white shadow-[0_0_0_1px_#e4e1d8]" : "hover:bg-[#ebe8df]")}>
                <Thumb item={i} size={40} />
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-[13px] text-[#171717]", on ? "font-semibold" : "font-medium")}>{i.title || "Untitled"}</span>
                  <span className="flex items-center gap-1.5 truncate text-xs text-[#8a8780]">
                    {warn && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#d97706]" aria-label="needs attention" />}
                    <span className="truncate">{[STATUS[i.status]?.label || i.status, itemNo(i)].filter(Boolean).join(" · ")}</span>
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
        {!isLoading && rows.length === 0 && <li className="px-2 py-6 text-center text-[13px] text-[#8a8780]">{items.length ? "Nothing matches." : "Your items will list here."}</li>}
        {rows.length > visible.length && (
          <li className="px-2 pt-2"><button type="button" onClick={() => setShown((s) => s + SHOW)} className="h-8 w-full rounded-lg border border-[#e4e1d8] bg-white text-[13px] font-medium text-[#404040] hover:bg-[#faf9f6]">Show more ({rows.length - visible.length})</button></li>
        )}
      </ul>
    </div>
  );
}
