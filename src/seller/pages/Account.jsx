import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Btn, Card, Field, INPUT, TEXTAREA, PageHeader, Spinner } from "../ui";
import { useMe, useProfile } from "../data";
import { money } from "../lib";
import { END_TIMES, PHASE_DAYS, PREVIEW_DAYS, daysLabel, timeLabel } from "@/lib/timing";
import { useQueryClient } from "@tanstack/react-query";

const SECTIONS = [["profile", "Profile"], ["defaults", "Selling defaults"], ["fees", "Fees and payouts"], ["team", "Team"], ["alerts", "Notifications"]];
const NOTIFY = [["notify_offer", "An offer comes in under my reserve", true], ["notify_sold", "A lot sells", true], ["notify_question", "A buyer asks a question", true], ["notify_daily", "Daily summary", false]];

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
      ...Object.fromEntries(NOTIFY.map(([k, , d]) => [k, p[k] ?? d])),
    });
  }, [profile, isLoading, me, f]);

  if (isLoading || !f) return <Spinner />;
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setDirty(true); setMsg(null); };

  const save = async () => {
    setBusy(true); setMsg(null);
    try {
      const body = { ...f, city: f.city.trim(), state: f.state.trim(), location: [f.city.trim(), f.state.trim()].filter(Boolean).join(", ") };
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

  const tiers = profile?.bid_increment_tiers || [];
  const place = [f.city, f.state].filter(Boolean).join(", ");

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
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border border-[#e7e5e4] bg-[#fafaf9] text-xs text-[#6b6b6b]">
                {f.logo_url ? <img src={f.logo_url} alt="Your logo" className="h-full w-full object-contain" /> : "Logo"}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="m-0 text-[13px] text-[#525252]">Shown on your storefront and messages. Lot cards never show your name.</p>
                <label className="inline-flex h-9 w-fit cursor-pointer items-center rounded-[9px] border border-[#e7e5e4] bg-white px-3.5 text-[13px] font-semibold hover:bg-[#fafaf9] focus-within:ring-2 focus-within:ring-[#171717]">
                  {f.logo_url ? "Replace logo" : "Upload a logo"}<input type="file" accept="image/*" className="sr-only" onChange={(e) => uploadLogo(e.target.files?.[0])} />
                </label>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Gallery or seller name"><input className={INPUT} value={f.display_name} onChange={(e) => set("display_name", e.target.value)} /></Field>
              <Field label="Website" optional><input className={INPUT} value={f.website} onChange={(e) => set("website", e.target.value)} /></Field>
              <Field label="City"><input className={INPUT} value={f.city} onChange={(e) => set("city", e.target.value)} /></Field>
              <Field label="State"><input className={INPUT} value={f.state} onChange={(e) => set("state", e.target.value)} maxLength={20} /></Field>
            </div>
            <p className="-mt-1 m-0 text-xs text-[#6b6b6b]">City and state appear on every lot{place ? ` as “${place}”` : ""}. Your street address is never shown.</p>
            <Field label="About"><textarea className={TEXTAREA} rows={3} value={f.about} onChange={(e) => set("about", e.target.value)} /></Field>
          </Card>

          <Card id="defaults" className="flex scroll-mt-6 flex-col gap-4 p-6" aria-labelledby="h-defaults">
            <div>
              <h2 id="h-defaults" className="m-0 text-base font-semibold">Selling defaults</h2>
              <p className="m-0 mt-1 text-[13px] text-[#6b6b6b]">Filled in on every new item and import. You can change them per lot.</p>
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
            <Field label="Shipping note for buyers" optional hint="Filled in on new items."><input className={INPUT} value={f.shipping_info} onChange={(e) => set("shipping_info", e.target.value)} placeholder="Ships within 5 business days, fully insured." /></Field>
            {tiers.length > 0 && (
              <div>
                <p className="m-0 mb-2 text-[13px] font-medium text-[#404040]">Bid steps</p>
                <div className="grid grid-cols-2 gap-2 text-[13px] sm:grid-cols-4">
                  {tiers.map((t, k) => (
                    <span key={k} className="rounded-lg bg-[#fafaf9] px-3 py-2.5">{k === tiers.length - 1 ? "Above" : `To ${money(t.max)}`} · <strong>{money(t.increment)}</strong></span>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <Card id="fees" className="flex scroll-mt-6 flex-col gap-4 p-6" aria-labelledby="h-fees">
            <h2 id="h-fees" className="m-0 text-base font-semibold">Fees and payouts</h2>
            <p className="m-0 text-sm text-[#404040]">The buyer pays Everything Valuable a service fee of <strong>10% + $30</strong> up front. Half of it is credited to them against the price they owe you.</p>
            <p className="m-0 rounded-[10px] bg-[#fafaf9] px-4 py-3 text-sm text-[#404040]">On a $1,000 sale: the buyer pays a $130 fee, $65 is credited, and you invoice them $935.</p>
            <Field label="Payment instructions on your invoices" hint="How buyers pay you: wire details, check address, or a payment link.">
              <textarea className={TEXTAREA} rows={3} value={f.payment_instructions} onChange={(e) => set("payment_instructions", e.target.value)} />
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#e7e5e4] px-4 py-3">
              <span className="text-sm"><strong className="font-semibold">Payout account</strong> <span className="text-[#6b6b6b]">Not connected yet. For now, buyers pay you directly from your invoice.</span></span>
              <Btn size="sm" disabled>Connect payouts (coming soon)</Btn>
            </div>
          </Card>

          <Card id="team" className="flex scroll-mt-6 flex-col gap-4 p-6" aria-labelledby="h-team">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="h-team" className="m-0 text-base font-semibold">Team</h2>
              <Btn size="sm" disabled>Invite someone (coming soon)</Btn>
            </div>
            <ul className="m-0 list-none rounded-[10px] border border-[#f0efed] p-0">
              <li className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><span>{me?.email}</span><span className="text-[#6b6b6b]">Owner</span></li>
            </ul>
          </Card>

          <Card id="alerts" className="flex scroll-mt-6 flex-col gap-1 p-6" aria-labelledby="h-alerts">
            <h2 id="h-alerts" className="m-0 mb-2 text-base font-semibold">Notifications</h2>
            {NOTIFY.map(([k, l]) => (
              <label key={k} className="flex items-center justify-between gap-3 border-b border-[#f0efed] py-2.5 text-sm last:border-0">
                <span>{l}</span><input type="checkbox" checked={!!f[k]} onChange={(e) => set(k, e.target.checked)} />
              </label>
            ))}
            <p className="m-0 mt-2 text-xs text-[#6b6b6b]">Emails go to {me?.email}.</p>
          </Card>
        </div>
      </div>

      {(dirty || msg) && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#e7e5e4] bg-white/95 backdrop-blur md:left-60">
          <div className="mx-auto flex max-w-[1320px] items-center justify-end gap-3 px-4 py-3 md:px-10">
            {msg && <span className={msg.tone === "red" ? "text-[13px] text-[#b4091a]" : "text-[13px] text-[#1d6b3d]"} role="status">{msg.text}</span>}
            {dirty && <><span className="text-[13px] text-[#8a4207]">Unsaved changes</span><Btn size="sm" variant="dark" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save changes"}</Btn></>}
          </div>
        </div>
      )}
    </>
  );
}
