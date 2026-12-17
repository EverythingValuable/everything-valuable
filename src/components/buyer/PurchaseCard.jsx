import React from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { thumb } from "@/lib/utils";
import { linesOf } from "@/lib/invoiceMath";

const fmt = (n) => `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (iso) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");

const STATE = {
  sent: { label: "Ready to pay", tone: "bg-amber-50 text-amber-800 border-amber-200" },
  payment_reported: { label: "Payment sent", tone: "bg-neutral-50 text-neutral-700 border-neutral-200" },
  paid: { label: "Paid", tone: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  shipped: { label: "Paid", tone: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  delivered: { label: "Paid", tone: "bg-emerald-50 text-emerald-800 border-emerald-200" },
};

function Photos({ images }) {
  return (
    <div className="flex -space-x-3 shrink-0">
      {images.slice(0, 3).map((src, i) => (
        <img key={i} src={thumb(src, 160)} alt="" className="h-14 w-14 rounded-lg border-2 border-white object-cover bg-neutral-100" />
      ))}
      {!images.length && <div className="h-14 w-14 rounded-lg bg-neutral-100" />}
    </div>
  );
}

// An invoice the seller has sent: tap through to pay and to download it
export default function PurchaseCard({ invoice: inv }) {
  const lines = linesOf(inv);
  const st = STATE[inv.status] || STATE.sent;
  const seller = inv.seller?.name || "the seller";
  return (
    <Link to={`/invoice/${inv.id}`} className="flex items-center gap-4 rounded-2xl border border-neutral-200/80 bg-white p-4 hover:border-neutral-400 transition-colors">
      <Photos images={lines.map((l) => l.image).filter(Boolean)} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-neutral-900">{lines.length === 1 ? lines[0].title : `${lines.length} items from ${seller}`}</p>
        <p className="mt-0.5 text-xs text-neutral-500">Invoice {inv.number} from {seller}{inv.status === "sent" && inv.due_date ? ` · due ${Number(inv.due_days) === 0 ? "on receipt" : day(inv.due_date)}` : ""}</p>
        <span className={`mt-2 inline-block rounded-md border px-2 py-0.5 text-[11px] font-medium ${st.tone}`}>{st.label}</span>
      </div>
      <div className="text-right shrink-0">
        <p className="font-semibold tabular-nums text-neutral-900">{fmt(inv.total_amount)}</p>
        <ChevronRight className="ml-auto mt-1 h-4 w-4 text-neutral-400" />
      </div>
    </Link>
  );
}

// A win the seller hasn't invoiced yet
export function AwaitingInvoiceCard({ item }) {
  return (
    <Link to={`/item/${item.id}`} className="flex items-center gap-4 rounded-2xl border border-dashed border-neutral-300 bg-white p-4 hover:border-neutral-400 transition-colors">
      <Photos images={(item.images || []).slice(0, 1)} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-neutral-900">{item.title}</p>
        <p className="mt-0.5 text-xs text-neutral-500">You won this for {fmt(item.sold_price)}. The seller is preparing your invoice{item.fee_status === "failed" ? ", but your card was declined for the service fee: update it in Settings" : ""}.</p>
      </div>
    </Link>
  );
}
