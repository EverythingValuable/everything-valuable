import React, { useEffect, useState } from "react";
import ChangePassword from "@/components/shared/ChangePassword";
import { base44 } from "@/api/base44Client";
import { Btn, Card, Field, INPUT, TEXTAREA, PageHeader, Spinner } from "../ui";
import { useMe, useProfile } from "../data";
import { END_TIMES, PHASE_DAYS, PREVIEW_DAYS, daysLabel, timeLabel } from "@/lib/timing";
import { useQueryClient } from "@tanstack/react-query";
import RichText from "@/components/invoice/RichText";

const SECTIONS = [["profile", "Profile"], ["defaults", "Selling defaults"], ["shipping", "Shipping and terms"], ["invoices", "Invoices"], ["fees", "Fees and payouts"], ["team", "Team"], ["alerts", "Notifications"], ["password", "Password"]];
const blankShipper = { name: "", phone: "", email: "" };
const NOTIFY = [["notify_offer", "An offer comes in under my reserve", true], ["notify_sold", "An item sells", true], ["notify_question", "A buyer asks a question", true], ["notify_daily", "A summary each morning, when there is something to report", false]];

// LiveAuctioneers' usual steps, used until a seller sets their own
const DEFAULT_STEPS = [[0, 5], [50, 10], [100, 25], [500, 50], [1000, 100], [2000, 250], [5000, 500], [10000, 1000], [50000, 2500], [100000, 5000]].map(([min, increment]) => ({ min, increment }));

// Rows of "from / increment" into the stored tiers (min, max, increment), or a message to show
function stepsFromRows(rows) {
  const list = rows.map((r) => ({ min: Number(r.from) || 0, increment: Number(r.increment) || 0 }));
  if (list.some((t) => t.increment <= 0)) return "Every bid step needs an amount above $0.";
  list[0].min = 0;
  for (let k = 1; k < list.length; k++) if (!(list[k].min > list[k - 1].min)) return "Bid steps need to go up: each “from” amount must be higher than the one above it.";
  return list.map((t, k) => ({ ...t, max: k < list.length - 1 ? Math.round((list[k + 1].min - 0.01) * 100) / 100 : 999999999 }));
}

export default function Account() {
  const { data: me } = useMe();
  const { data: profile, isLoading } = useProfile();
  const qc = useQueryClient();
  const [f, setF] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    if (f || isLoading) return;
    const p = profile || {};
    setF({
      display_name: p.display_name || me?.full_name || "", website: p.website || "", city: p.city || "", state: p.state || "",
      about: p.about || p.bio || "", logo_url: p.logo_url || "",
      default_first_bids_hours: p.default_first_bids_hours || 72, default_phase_2_hours: p.default_phase_2_hours || 72,
      default_prisometer_hours: p.default_prisometer_hours || 72, default_below_reserve_percent: p.default_below_reserve_percent || 10,
      default_preview_end_time: p.default_preview_end_time || "",
      payment_instructions: p.payment_instructions || "", shipping_info: p.shipping_info || "",
      pickup_available: p.pickup_available ?? true, pickup_details: p.pickup_details || "", seller_ships: p.seller_ships ?? false,
      shippers: Array.isArray(p.shippers) && p.shippers.length ? p.shippers : [], terms_and_conditions: p.terms_and_conditions || "",
      invoice_prefix: p.invoice_prefix || (p.display_name || me?.full_name || "EV").split(/\s+/).map((w) => w[0]).join("").slice(0, 3).toUpperCase(),
      default_due_days: p.default_due_days ?? 7, address_line1: p.address_line1 || "", zip: p.zip || "", phone: p.phone || "", contact_email: p.contact_email || "", default_tax_rate: p.default_tax_rate ?? "", payment_link: p.payment_link || "",
      tiers: (p.bid_increment_tiers?.length ? p.bid_increment_tiers : DEFAULT_STEPS).map((t) => ({ from: String(t.min), increment: String(t.increment) })),
      ...Object.fromEntries(NOTIFY.map(([k, , d]) => [k, p[k] ?? d])),
    });
  }, [profile, isLoading, me, f]);

  if (isLoading || !f) return <Spinner />;
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setDirty(true); setMsg(null); };

  const save = async () => {
    setBusy(true); setMsg(null);
    const steps = stepsFromRows(f.tiers);
    if (typeof steps === "string") { setMsg({ tone: "red", text: steps }); setBusy(false); return; }
    try {
      const { tiers: _rows, ...rest } = f;
      const body = {
        ...rest, bid_increment_tiers: steps,
        city: f.city.trim(), state: f.state.trim(), location: [f.city.trim(), f.state.trim()].filter(Boolean).join(", "),
        shippers: f.shippers.map((x) => ({ name: (x.name || "").trim(), phone: (x.phone || "").trim(), email: (x.email || "").trim() })).filter((x) => x.name),
        payment_link: /^https:\/\//i.test(f.payment_link) ? f.payment_link : "",
      };
      if (f.payment_link && !body.payment_link) { setMsg({ tone: "red", text: "The payment link has to start with https://" }); setBusy(false); return; }
      if (profile?.id) await base44.entities.SellerProfile.update(profile.id, body);
      else await base44.entities.SellerProfile.create({ ...body, user_email: me.email });
      await qc.invalidateQueries({ queryKey: ["seller-profile"] });
      setDirty(false);
      setMsg({ tone: "green", text: "Saved." });
    } catch (e) { setMsg({ tone: "red", text: e.message }); }
    setBusy(false);
  };

  const uploadLogo = async (file) => {
    if (!file) return;
    try { const { file_url } = await base44.integrations.Core.UploadFile({ file }); set("logo_url", file_url); }
    catch (e) { setMsg({ tone: "red", text: e.message }); }
  };

  const place = [[f.city, f.state].filter(Boolean).join(", "), f.zip].filter(Boolean).join(" ");

  return (
    <>
      <PageHeader title="Account" />
      <div className="flex flex-wrap items-start gap-6">
        <nav aria-label="Account sections" className="flex min-w-0 flex-[1_1_180px] flex-row flex-wrap gap-1 lg:sticky lg:top-6 lg:max-w-[200px] lg:flex-col">
          {SECTIONS.map(([id, l]) => <a key={id} href={`#${id}`} className="rounded-lg px-3 py-2 text-sm font-medium text-[#525252] hover:bg-white hover:text-[#171717]">{l}</a>)}
        </nav>

        <div className="flex min-w-0 flex-[999_1_600px] flex-col gap-5 pb-20">
          <Card id="profile" className="flex scroll-mt-6 flex-col gap-4 p-6" aria-labelledby="h-profile">
            <h2 id="h-profile" className="m-0 text-base font-semibold">Profile</h2>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border border-[#e5e5e5] bg-[#fafafa] text-xs text-[#6b6b6b]">
                {f.logo_url ? <img src={f.logo_url} alt="Your logo" className="h-full w-full object-contain" /> : "Logo"}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="m-0 text-[13px] text-[#525252]">Shown on your storefront and messages. Item cards never show your name.</p>
                <label className="inline-flex h-9 w-fit cursor-pointer items-center rounded-[9px] border border-[#e5e5e5] bg-white px-3.5 text-[13px] font-semibold hover:bg-[#fafafa] focus-within:ring-2 focus-within:ring-[#171717]">
                  {f.logo_url ? "Replace logo" : "Upload a logo"}<input type="file" accept="image/*" className="sr-only" onChange={(e) => uploadLogo(e.target.files?.[0])} />
                </label>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Gallery or seller name"><input className={INPUT} value={f.display_name} onChange={(e) => set("display_name", e.target.value)} /></Field>
              <Field label="Website" optional><input className={INPUT} value={f.website} onChange={(e) => set("website", e.target.value)} /></Field>
              <Field label="City"><input className={INPUT} value={f.city} onChange={(e) => set("city", e.target.value)} /></Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="State"><input className={INPUT} value={f.state} onChange={(e) => set("state", e.target.value)} maxLength={20} /></Field>
                <Field label="ZIP"><input className={INPUT} value={f.zip} onChange={(e) => set("zip", e.target.value)} autoComplete="postal-code" maxLength={10} /></Field>
              </div>
            </div>
            <p className="-mt-1 m-0 text-xs text-[#6b6b6b]">City, state and ZIP appear on every item{place ? ` as “${place}”` : ""}. Your street address only appears on your invoices.</p>
            <Field label="About"><textarea className={TEXTAREA} rows={3} value={f.about} onChange={(e) => set("about", e.target.value)} /></Field>
          </Card>

          <Card id="defaults" className="flex scroll-mt-6 flex-col gap-4 p-6" aria-labelledby="h-defaults">
            <div>
              <h2 id="h-defaults" className="m-0 text-base font-semibold">Selling defaults</h2>
              <p className="m-0 mt-1 text-[13px] text-[#6b6b6b]">Filled in on every new item and import. You can change them per item.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              {[["default_first_bids_hours", "1stBid$ Preview", PREVIEW_DAYS], ["default_phase_2_hours", "Make It Mine", PHASE_DAYS], ["default_prisometer_hours", "PRI$OMETER", PHASE_DAYS]].map(([k, l, list]) => {
                const d = Math.max(1, Math.round(f[k] / 24));
                const opts = list.includes(d) ? list : [...list, d].sort((x, y) => x - y);
                return <Field key={k} label={l}><select className={INPUT} value={d} onChange={(e) => set(k, Number(e.target.value) * 24)}>{opts.map((x) => <option key={x} value={x}>{daysLabel(x)}</option>)}</select></Field>;
              })}
            </div>
            <Field label="Previews end at" className="max-w-sm" hint="You can still pick an exact end date on any item.">
              <select className={INPUT} value={f.default_preview_end_time} onChange={(e) => set("default_preview_end_time", e.target.value)}>
                <option value="">The same time of day they start</option>
                {END_TIMES.map((t) => <option key={t} value={t}>{timeLabel(t)} on the last day</option>)}
              </select>
            </Field>
            <Field label="How far under the reserve the price can go" className="max-w-sm">
              <select className={INPUT} value={f.default_below_reserve_percent} onChange={(e) => set("default_below_reserve_percent", Number(e.target.value))}>{[10, 15, 20].map((p) => <option key={p} value={p}>{p}%</option>)}</select>
            </Field>
            <div className="flex flex-col gap-2">
              <div>
                <p className="m-0 text-[13px] font-medium text-[#404040]">Bid steps</p>
                <p className="m-0 mt-0.5 text-xs text-[#6b6b6b]">How much each next bid goes up, based on the current bid. Buyers see this table under the bid buttons. Changes apply to your live items right away.</p>
              </div>
              <div className="grid max-w-md grid-cols-[1fr_1fr_auto] items-center gap-x-2 gap-y-2 text-[13px]">
                <span className="text-xs font-medium text-[#6b6b6b]">Current bid from</span><span className="text-xs font-medium text-[#6b6b6b]">Next bid goes up by</span><span />
                {f.tiers.map((t, k) => (
                  <React.Fragment key={k}>
                    <input aria-label={`Step ${k + 1}: current bid from`} className={INPUT} inputMode="decimal" value={t.from} disabled={k === 0} onChange={(e) => set("tiers", f.tiers.map((x, j) => (j === k ? { ...x, from: e.target.value.replace(/[^0-9.]/g, "") } : x)))} />
                    <input aria-label={`Step ${k + 1}: increment`} className={INPUT} inputMode="decimal" value={t.increment} onChange={(e) => set("tiers", f.tiers.map((x, j) => (j === k ? { ...x, increment: e.target.value.replace(/[^0-9.]/g, "") } : x)))} />
                    {k === 0 ? <span className="w-[68px]" /> : <button type="button" onClick={() => set("tiers", f.tiers.filter((_, j) => j !== k))} className="h-10 w-[68px] rounded-[10px] text-[13px] text-[#b4091a] hover:bg-[#fdecee]">Remove</button>}
                  </React.Fragment>
                ))}
              </div>
              <button type="button" onClick={() => set("tiers", [...f.tiers, { from: "", increment: "" }])} className="h-9 w-fit rounded-[9px] border border-dashed border-[#d4d4d4] px-3 text-[13px] text-[#525252] hover:border-[#a3a3a3]">+ Add a step</button>
            </div>
          </Card>

          <Card id="shipping" className="flex scroll-mt-6 flex-col gap-4 p-6" aria-labelledby="h-shipping">
            <div>
              <h2 id="h-shipping" className="m-0 text-base font-semibold">Shipping and terms</h2>
              <p className="m-0 mt-1 text-[13px] text-[#6b6b6b]">Shown on every item page and printed on every invoice.</p>
            </div>
            <label className="flex items-start gap-2.5 text-sm"><input type="checkbox" className="mt-1" checked={!!f.pickup_available} onChange={(e) => set("pickup_available", e.target.checked)} /><span>Buyers can pick up{f.city ? ` in ${[f.city, f.state].filter(Boolean).join(", ")}` : ""}</span></label>
            {f.pickup_available && <Field label="Pickup details" optional><input className={INPUT} value={f.pickup_details} onChange={(e) => set("pickup_details", e.target.value)} placeholder="By appointment, weekdays 10 to 4" /></Field>}
            <label className="flex items-start gap-2.5 text-sm"><input type="checkbox" className="mt-1" checked={!!f.seller_ships} onChange={(e) => set("seller_ships", e.target.checked)} /><span>I ship items myself</span></label>
            <div className="flex flex-col gap-2">
              <p className="m-0 text-[13px] font-medium text-[#404040]">Shippers buyers can use {f.seller_ships ? <span className="font-normal text-[#6b6b6b]">optional</span> : null}</p>
              {f.shippers.map((sh, k) => (
                <div key={k} className="grid gap-2 rounded-[10px] border border-[#efefef] p-3 sm:grid-cols-[1.4fr_1fr_1.2fr_auto]">
                  {[["name", "Company"], ["phone", "Phone"], ["email", "Email or website"]].map(([key, label]) => (
                    <input key={key} aria-label={`${label}, shipper ${k + 1}`} placeholder={label} className={INPUT} value={sh[key] || ""}
                      onChange={(e) => set("shippers", f.shippers.map((x, j) => (j === k ? { ...x, [key]: e.target.value } : x)))} />
                  ))}
                  <button type="button" onClick={() => set("shippers", f.shippers.filter((_, j) => j !== k))} className="h-10 rounded-[10px] px-3 text-[13px] text-[#b4091a] hover:bg-[#fdecee]">Remove</button>
                </div>
              ))}
              <button type="button" onClick={() => set("shippers", [...f.shippers, { ...blankShipper }])} className="h-9 w-fit rounded-[9px] border border-dashed border-[#d4d4d4] px-3 text-[13px] text-[#525252] hover:border-[#a3a3a3]">+ Add a shipper</button>
            </div>
            <Field label="Shipping note" optional hint="Anything else buyers should know about getting their item."><input className={INPUT} value={f.shipping_info} onChange={(e) => set("shipping_info", e.target.value)} placeholder="We pack and hold items for the shipper of your choice." /></Field>
            <Field label="Terms of sale" hint="Buyers agree to these before they bid or use Make It Mine on your items.">
              <textarea className={TEXTAREA} rows={6} value={f.terms_and_conditions} onChange={(e) => set("terms_and_conditions", e.target.value)} placeholder="All items are sold as is. Payment is due within 7 days of the invoice. Items must be collected within 30 days of payment." />
            </Field>
          </Card>

          <Card id="invoices" className="flex scroll-mt-6 flex-col gap-4 p-6" aria-labelledby="h-invoices">
            <div>
              <h2 id="h-invoices" className="m-0 text-base font-semibold">Invoices</h2>
              <p className="m-0 mt-1 text-[13px] text-[#6b6b6b]">Filled in on every new invoice. You can change them on each one.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Street address" optional hint="Printed on your invoices only."><input className={INPUT} value={f.address_line1} onChange={(e) => set("address_line1", e.target.value)} autoComplete="street-address" /></Field>
              <Field label="Phone" optional><input className={INPUT} value={f.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" /></Field>
              <Field label="Email for buyers" optional hint={`Buyers' replies go here. Leave empty to use ${me?.email || "your sign-in email"}.`}><input className={INPUT} type="email" value={f.contact_email} onChange={(e) => set("contact_email", e.target.value.trim())} /></Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Invoice numbers start with" hint={`Like ${f.invoice_prefix || "CH"}-0001`}><input className={INPUT} maxLength={6} value={f.invoice_prefix} onChange={(e) => set("invoice_prefix", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} /></Field>
              <Field label="Payment due">
                <select className={INPUT} value={f.default_due_days} onChange={(e) => set("default_due_days", Number(e.target.value))}>
                  <option value={0}>On receipt</option><option value={3}>In 3 days</option><option value={7}>In 7 days</option><option value={14}>In 14 days</option><option value={30}>In 30 days</option>
                </select>
              </Field>
              <Field label="Sales tax rate" optional hint="Your call as the seller."><input className={INPUT} inputMode="decimal" value={f.default_tax_rate} onChange={(e) => set("default_tax_rate", e.target.value.replace(/[^0-9.]/g, ""))} placeholder="%" /></Field>
            </div>
            <Field label="Payment link" optional hint="Your own Stripe, PayPal or Square link. Buyers get a Pay button that opens it."><input className={INPUT} value={f.payment_link} onChange={(e) => set("payment_link", e.target.value.trim())} placeholder="https://" /></Field>
            <Field label="Payment instructions" hint="Wire details, check address, or other ways to pay you. Simple HTML works: <p>, <strong>, <ul><li>, <a href>, <br>.">
              <textarea className={TEXTAREA + " font-mono text-[13px]"} rows={8} value={f.payment_instructions} onChange={(e) => set("payment_instructions", e.target.value)} />
            </Field>
            {f.payment_instructions && (
              <div>
                <p className="m-0 mb-1.5 text-xs font-medium text-[#6b6b6b]">How it looks on your invoices</p>
                <RichText text={f.payment_instructions} className="rounded-[10px] border border-[#efefef] bg-[#fafafa] px-4 py-3 text-sm text-[#404040]" />
              </div>
            )}
          </Card>

          <Card id="fees" className="flex scroll-mt-6 flex-col gap-4 p-6" aria-labelledby="h-fees">
            <h2 id="h-fees" className="m-0 text-base font-semibold">Fees and payouts</h2>
            <p className="m-0 text-sm text-[#404040]">The buyer pays Everything Valuable a service fee of <strong>10% + $30</strong> up front. Half of it is credited to them against the price they owe you.</p>
            <p className="m-0 rounded-[10px] bg-[#fafafa] px-4 py-3 text-sm text-[#404040]">On a $1,000 sale: the buyer pays a $130 fee, $65 is credited, and you invoice them $935.</p>
            <p className="m-0 text-sm text-[#404040]">There are no payouts from Everything Valuable. Buyers pay you directly for the item, using the payment link and instructions on your invoice. We never hold the money for your items.</p>
          </Card>

          <Card id="team" className="flex scroll-mt-6 flex-col gap-4 p-6" aria-labelledby="h-team">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="h-team" className="m-0 text-base font-semibold">Team</h2>
              <Btn size="sm" disabled>Invite someone (coming soon)</Btn>
            </div>
            <ul className="m-0 list-none rounded-[10px] border border-[#efefef] p-0">
              <li className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><span>{me?.email}</span><span className="text-[#6b6b6b]">Owner</span></li>
            </ul>
          </Card>

          <Card id="alerts" className="flex scroll-mt-6 flex-col gap-1 p-6" aria-labelledby="h-alerts">
            <h2 id="h-alerts" className="m-0 mb-2 text-base font-semibold">Notifications</h2>
            {NOTIFY.map(([k, l]) => (
              <label key={k} className="flex items-center justify-between gap-3 border-b border-[#efefef] py-2.5 text-sm last:border-0">
                <span>{l}</span><input type="checkbox" checked={!!f[k]} onChange={(e) => set(k, e.target.checked)} />
              </label>
            ))}
            <p className="m-0 mt-2 text-xs text-[#6b6b6b]">Emails go to {me?.email}.</p>
          </Card>

          <Card id="password" className="flex scroll-mt-6 flex-col gap-4 p-6" aria-labelledby="h-password">
            <h2 id="h-password" className="m-0 text-base font-semibold">Password</h2>
            <ChangePassword inputClass={INPUT} buttonClass="inline-flex h-10 items-center rounded-[10px] bg-[#171717] px-4 text-sm font-medium text-white hover:bg-black disabled:opacity-40" />
          </Card>
        </div>
      </div>

      {(dirty || msg) && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#e5e5e5] bg-white/95 backdrop-blur md:left-60">
          <div className="mx-auto flex max-w-[1320px] items-center justify-end gap-3 px-4 py-3 md:px-10">
            {msg && <span className={msg.tone === "red" ? "text-[13px] text-[#b4091a]" : "text-[13px] text-[#1d6b3d]"} role="status">{msg.text}</span>}
            {dirty && <><span className="text-[13px] text-[#8a4207]">Unsaved changes</span><Btn size="sm" variant="dark" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save changes"}</Btn></>}
          </div>
        </div>
      )}
    </>
  );
}
