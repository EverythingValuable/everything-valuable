import React, { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Download, ExternalLink } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { callFunction } from "@/lib/callFunction";
import { linesOf } from "@/lib/invoiceMath";
import InvoiceDocument, { invoiceView } from "@/components/invoice/InvoiceDocument";
import RichText from "@/components/invoice/RichText";

const fmt = (n) => `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (iso) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");

// One invoice. The buyer pays from here (on the seller's own payment page) and says when they've paid.
// The seller opens it to print or save it as a PDF.
export default function InvoicePage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const printed = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const { data: me, isLoading: loadingMe } = useQuery({ queryKey: ["currentUser"], queryFn: () => base44.auth.me().catch(() => null) });
  const { data: inv, isLoading, refetch } = useQuery({
    queryKey: ["invoice", id, me?.email],
    queryFn: () => base44.entities.Invoice.filter({ id }).then((r) => r[0] || null),
    enabled: !!me,
  });
  const isSeller = !!inv && me?.email === inv.seller_email;
  const { data: profile } = useQuery({
    queryKey: ["seller-profile", inv?.seller_email],
    queryFn: () => base44.entities.SellerProfile.filter({ user_email: inv.seller_email }).then((r) => r[0] || null),
    enabled: !!inv && !inv.seller,
  });
  const { data: buyerProfile } = useQuery({
    queryKey: ["invoice-buyer", inv?.buyer_email],
    queryFn: () => base44.entities.BuyerProfile.filter({ user_email: inv.buyer_email }).then((r) => r[0] || null),
    enabled: !!inv && !inv.bill_to,
  });

  const ready = !!inv && (!!inv.seller || profile !== undefined);
  useEffect(() => {
    if (ready && params.get("print") && !printed.current) {
      printed.current = true;
      setTimeout(() => window.print(), 400);
    }
  }, [ready, params]);

  if (loadingMe || (me && isLoading)) return <div className="mx-auto max-w-3xl px-6 py-20 text-center text-sm text-neutral-500">Loading…</div>;
  if (!me) {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <p className="text-lg font-semibold text-neutral-900">Sign in to see your invoice</p>
        <button onClick={() => base44.auth.redirectToLogin(window.location.href)} className="mt-4 h-11 rounded-xl bg-neutral-900 px-5 text-sm font-semibold text-white">Sign in</button>
      </div>
    );
  }
  if (!inv) return <div className="mx-auto max-w-md px-6 py-20 text-center text-sm text-neutral-600">This invoice couldn’t be found. <Link to="/buyer?tab=purchases" className="font-semibold underline">Your purchases</Link></div>;

  const v = invoiceView(inv, { profile, buyerProfile });
  const seller = v.seller?.name || "the seller";
  const link = /^https:\/\//i.test(inv.payment_link || "") ? inv.payment_link : null;
  const lines = linesOf(inv);
  const step = inv.status === "paid" ? 3 : inv.status === "payment_reported" ? 2 : 1;

  const reportPaid = async () => {
    setBusy(true); setError(null);
    try { await callFunction("invoiceAction", { action: "report_paid", invoiceId: inv.id }); await refetch(); }
    catch (e) { setError(e.message); }
    setBusy(false);
  };

  return (
    <div className="bg-[#f5f5f4] min-h-[70vh]">
      <div className="mx-auto max-w-4xl px-4 md:px-6 py-8 md:py-12 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
          <div>
            <p className="text-[13px] text-neutral-500">
              {isSeller ? <Link to={`/seller/invoice/${inv.id}`} className="hover:underline">Back to the invoice</Link> : <><Link to="/buyer?tab=purchases" className="hover:underline">My account / Purchases</Link></>}
            </p>
            <h1 className="mt-1 text-2xl md:text-[28px] font-semibold tracking-tight text-neutral-900">Invoice from {seller}</h1>
            <p className="mt-1 text-sm text-neutral-600">{inv.number} · {lines.length} {lines.length === 1 ? "item" : "items"}{inv.status === "cancelled" ? " · cancelled" : inv.status === "draft" ? " · draft, not sent yet" : Number(inv.due_days) === 0 ? " · due on receipt" : inv.due_date ? ` · due ${day(inv.due_date)}` : ""}</p>
          </div>
          <button onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-neutral-200 bg-white px-4 text-sm font-semibold text-neutral-900 hover:bg-neutral-50">
            <Download className="h-4 w-4" /> Download PDF
          </button>
        </div>

        {!isSeller && inv.status !== "cancelled" && (
          <div className="grid gap-5 md:grid-cols-[1fr_1.1fr] print:hidden">
            <ol className="m-0 grid list-none grid-cols-4 gap-2 self-start rounded-2xl border border-neutral-200/80 bg-white p-5" aria-label="Where this invoice is">
              {["Invoice sent", "You sent payment", "Seller confirmed", "Picked up or shipped"].map((label, k) => (
                <li key={label} className="min-w-0">
                  <div className={`h-1 rounded-full ${k < step ? "bg-neutral-900" : "bg-neutral-200"}`} />
                  <p className={`mt-2 text-xs leading-snug ${k < step ? "text-neutral-900" : "text-neutral-500"} ${k === step - 1 ? "font-semibold" : "font-medium"}`}>{label}</p>
                </li>
              ))}
            </ol>

            <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 space-y-3">
              {inv.status === "sent" && (
                <>
                  <p className="text-[15px] font-semibold text-neutral-900">Pay the seller</p>
                  {link && (
                    <>
                      <a href={link} target="_blank" rel="noopener noreferrer nofollow" className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-neutral-900 text-[15px] font-semibold text-white hover:bg-black">
                        Pay {seller} {fmt(inv.total_amount)} <ExternalLink className="h-4 w-4" />
                      </a>
                      <p className="text-xs text-neutral-500">Opens {seller}’s own payment page. Everything Valuable doesn’t handle this payment.</p>
                    </>
                  )}
                  {inv.payment_instructions && (
                    <div>
                      <p className="text-[13px] font-medium text-neutral-900">{link ? "Other ways to pay" : `How to pay ${fmt(inv.total_amount)}`}</p>
                      <RichText text={inv.payment_instructions} className="mt-0.5 text-sm text-neutral-600" />
                    </div>
                  )}
                  {!link && !inv.payment_instructions && <p className="text-sm text-neutral-600">{seller} will tell you how to pay. Reply to their invoice email with any questions.</p>}
                  <button onClick={reportPaid} disabled={busy} className="h-11 w-full rounded-xl border border-neutral-300 text-sm font-semibold text-neutral-900 hover:bg-neutral-50 disabled:opacity-50">
                    {busy ? "Sending…" : "I’ve sent payment"}
                  </button>
                  {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                </>
              )}
              {inv.status === "payment_reported" && (
                <p className="text-sm text-neutral-700"><span className="font-semibold text-neutral-900">Payment sent. </span>We let {seller} know. They’ll confirm once it arrives, and you’ll get an email.</p>
              )}
              {inv.status === "paid" && (
                <p className="flex items-start gap-2 text-sm text-neutral-700"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" /><span><span className="font-semibold text-neutral-900">Paid. </span>{seller} confirmed your payment{inv.paid_at ? ` on ${day(inv.paid_at)}` : ""}. Next: arrange pickup or a shipper, as set out below.</span></p>
              )}
              {lines[0] && <Link to={`/item/${lines[0].item_id}`} className="inline-block text-[13px] text-neutral-600 underline underline-offset-2 hover:text-neutral-900">Message {seller}</Link>}
            </div>
          </div>
        )}
        {inv.status === "cancelled" && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 print:hidden">This sale was cancelled, so there’s nothing to pay.</p>}

        <div className="overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-sm print:border-0 print:shadow-none">
          <InvoiceDocument view={v} />
        </div>
      </div>
    </div>
  );
}
