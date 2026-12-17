import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, FileText, MapPin, Truck } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { BUYING_RULES, EV_TERMS_VERSION } from "@/lib/terms";

// A shipper's email or website as a safe link
function contactLink(v) {
  const s = String(v || "").trim();
  if (!s) return null;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return { href: `mailto:${s}`, label: s };
  const url = /^https?:\/\//i.test(s) ? s : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(s) ? `https://${s}` : null;
  return url ? { href: url, label: s.replace(/^https?:\/\//i, "").replace(/\/$/, "") } : { href: null, label: s };
}

export function sellerPlace(profile) {
  const cs = [profile?.city, profile?.state].filter(Boolean).join(", ");
  return [cs, profile?.zip].filter(Boolean).join(" ");
}

// How the buyer gets the item: from the seller's Account settings, plus any note on this lot
export function PickupShipping({ profile, item }) {
  const place = sellerPlace(profile) || item?.display_location || "";
  const shippers = (profile?.shippers || []).filter((s) => s?.name);
  const pickup = profile ? profile.pickup_available !== false : false;
  const ships = !!profile?.seller_ships;
  const nothingSet = !pickup && !ships && !shippers.length && !profile?.shipping_info;

  return (
    <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 md:p-6 space-y-3">
      <div className="flex items-center gap-2">
        <Truck className="w-4 h-4 text-neutral-700" />
        <h2 className="text-[15px] font-semibold text-neutral-900">Pickup and shipping</h2>
      </div>
      {pickup && (
        <p className="flex items-start gap-1.5 text-sm text-neutral-700">
          <MapPin className="w-4 h-4 text-neutral-400 mt-0.5 shrink-0" />
          <span>Pickup{place ? ` in ${place}` : ""}{profile?.pickup_details ? `. ${profile.pickup_details}` : ""}</span>
        </p>
      )}
      <p className="text-sm text-neutral-700">
        {ships ? "The seller can ship this item. They'll quote shipping on your invoice." : "The seller doesn't ship. Use a shipper of your choice, or one listed below."}
      </p>
      {shippers.length > 0 && (
        <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-100">
          {shippers.map((s, i) => {
            const link = contactLink(s.email || s.website);
            return (
              <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3 py-2.5 text-sm">
                <span className="font-medium text-neutral-900">{s.name}</span>
                <span className="text-neutral-500 text-[13px]">
                  {s.phone && <a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`} className="hover:text-neutral-900">{s.phone}</a>}
                  {s.phone && link && " · "}
                  {link && (link.href ? <a href={link.href} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 hover:text-neutral-900">{link.label}</a> : link.label)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {profile?.shipping_info && <p className="text-sm text-neutral-600 leading-relaxed">{profile.shipping_info}</p>}
      {item?.shipping_notes && <p className="text-sm text-neutral-600 leading-relaxed"><span className="font-medium text-neutral-900">This item: </span>{item.shipping_notes}</p>}
      {nothingSet && !item?.shipping_notes && <p className="text-sm text-neutral-600">Ask the seller below about pickup or shipping.</p>}
    </div>
  );
}

// The seller's terms of sale, shown on the lot page and the storefront
export function TermsOfSale({ profile, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const terms = String(profile?.terms_and_conditions || "").trim();
  return (
    <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 md:p-6">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="w-full flex items-center justify-between text-left">
        <span className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-neutral-700" />
          <span className="text-[15px] font-semibold text-neutral-900">Terms of sale</span>
        </span>
        {open ? <ChevronUp className="w-4 h-4 text-neutral-500" /> : <ChevronDown className="w-4 h-4 text-neutral-500" />}
      </button>
      {open && (
        <div className="pt-3 space-y-3 text-sm text-neutral-600 leading-relaxed">
          {terms ? <p className="whitespace-pre-wrap">{terms}</p> : <p>The seller hasn't added their own terms. Everything Valuable's buying rules apply.</p>}
          <p className="text-[13px]">You agree to these and to <Link to="/terms" className="text-neutral-900 underline underline-offset-2">Everything Valuable's buying rules</Link> before you bid or use Make It Mine.</p>
        </div>
      )}
    </div>
  );
}

// Has this buyer agreed to the current terms for this lot? (The server checks again.)
export function useTermsAgreed(item, user, profile) {
  const { data } = useQuery({
    queryKey: ["terms-agreement", item?.id, user?.email],
    queryFn: () => base44.entities.TermsAgreement.filter({ item_id: item.id, user_email: user.email }),
    enabled: !!item?.id && !!user?.email,
  });
  const terms = String(profile?.terms_and_conditions || "").trim();
  return !!(data || []).some((r) => r.ev_terms_version === EV_TERMS_VERSION && String(r.seller_terms || "") === terms);
}

// The tick box shown before a first bid and before every Make It Mine
export function TermsCheck({ checked, onChange, profile, sellerName }) {
  const [show, setShow] = useState(false);
  const terms = String(profile?.terms_and_conditions || "").trim();
  const who = sellerName || profile?.display_name || "the seller";
  return (
    <div className="rounded-lg border border-neutral-200 bg-white px-3.5 py-3 text-left">
      <label className="flex items-start gap-2.5 text-sm text-neutral-800 cursor-pointer">
        <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-neutral-900" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span>
          I agree to {terms ? <>{who}'s terms of sale and </> : null}Everything Valuable's buying rules, including the service fee charged to my card if I win.
        </span>
      </label>
      <button type="button" onClick={() => setShow((s) => !s)} className="mt-1.5 ml-[26px] text-xs text-neutral-500 underline underline-offset-2 hover:text-neutral-900">
        {show ? "Hide the terms" : "Read the terms"}
      </button>
      {show && (
        <div className="mt-2 ml-[26px] max-h-56 overflow-y-auto space-y-3 text-xs text-neutral-600 leading-relaxed">
          {terms && (
            <div>
              <p className="font-semibold text-neutral-900">{who}'s terms of sale</p>
              <p className="whitespace-pre-wrap mt-1">{terms}</p>
            </div>
          )}
          <div>
            <p className="font-semibold text-neutral-900">Everything Valuable's buying rules</p>
            <ul className="mt-1 list-disc pl-4 space-y-1">{BUYING_RULES.map((r) => <li key={r}>{r}</li>)}</ul>
          </div>
        </div>
      )}
    </div>
  );
}
