import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { callFunction } from "@/lib/callFunction";

// Sell with us: what selling here is, what it costs, and the application. One call to action: apply.
const WHY = [
  ["You set every price", "An opening bid, your asking price and a hidden reserve. Nothing sells under your reserve unless you say yes."],
  ["Buyers see your asking price from day one", "They can bid under it during the preview, or pay it with Make It Mine as soon as the preview ends."],
  ["The PRI$OMETER does the negotiating", "If nobody pays the asking price, it comes down until it meets the highest bid. Buyers never see when it stops, so they can't work out your reserve."],
  ["Bring a whole sale over", "Paste a LiveAuctioneers link or upload a spreadsheet. Unsold items come over with photos and descriptions; you add prices and publish."],
];

const STEPS = [
  ["Apply", "Tell us who you are and what you sell. We reply within two business days."],
  ["List", "Add items one at a time or in bulk. Set your prices and how long each stage runs."],
  ["Sell", "1stBid$ Preview, then Make It Mine, then the PRI$OMETER. Offers under your reserve come to you to accept or decline."],
  ["Get paid", "You invoice the buyer and they pay you directly. Pickup and shipping follow your own terms of sale."],
];

const SELLER_TYPES = [
  { value: "gallery", label: "Gallery" },
  { value: "dealer", label: "Dealer" },
  { value: "auction_house", label: "Auction house" },
  { value: "estate", label: "Estate" },
  { value: "other", label: "Other" },
];
const VALUE_RANGES = ["Under $1,000", "$1,000–$5,000", "$5,000–$25,000", "$25,000–$100,000", "Over $100,000", "Not sure"];

const input = "h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none";
const btnDark = "inline-flex h-11 items-center rounded-lg bg-neutral-900 px-5 text-sm font-medium text-white hover:bg-black disabled:opacity-50";

function Field({ label, optional, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-neutral-900">{label}{optional && <span className="font-normal text-neutral-500"> (optional)</span>}</span>
      {children}
    </label>
  );
}

function ApplyForm() {
  // Applying needs an account: the application, its emails and the approval all belong to it
  const { data: me, isLoading: loadingMe } = useQuery({ queryKey: ["me"], queryFn: () => base44.auth.me(), retry: false });
  const [form, setForm] = useState({ full_name: "", email: "", phone: "", seller_type: "", specialty: "", message: "", value_range: "" });
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  useEffect(() => { if (me) setForm((f) => ({ ...f, full_name: f.full_name || me.full_name || "", email: me.email })); }, [me]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.seller_type) { setError("Choose what kind of seller you are."); return; }
    setLoading(true); setError("");
    try { await callFunction("submitSellerApplication", form); setSubmitted(true); }
    catch (err) { setError(err.message); }
    setLoading(false);
  };

  if (loadingMe) return <div className="py-10" />;

  if (!me) {
    return (
      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <p className="font-medium text-neutral-900">Create a free account to apply</p>
        <p className="mt-1 text-sm text-neutral-600">Your application, our reply and your seller workspace all live on your account. It takes a minute.</p>
        <a href="/login?next=%2Fsell%23apply" className={`${btnDark} mt-4`}>Create an account or sign in</a>
      </div>
    );
  }
  if (["seller", "admin", "super_admin"].includes(me.role)) {
    return (
      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <p className="font-medium text-neutral-900">You're already a seller</p>
        <Link to="/seller" className={`${btnDark} mt-4`}>Go to your seller workspace</Link>
      </div>
    );
  }
  if (submitted || me.role === "pending_seller") {
    return (
      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <p className="font-medium text-neutral-900">Application received</p>
        <p className="mt-1 text-sm text-neutral-600">We've emailed {me.email} to confirm. We review applications within two business days and email you the decision.</p>
        <Link to="/browse" className="mt-4 inline-block text-sm underline underline-offset-2">Browse items</Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 rounded-xl border border-neutral-200 bg-white p-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Your name"><input className={input} value={form.full_name} onChange={(e) => set("full_name", e.target.value)} required /></Field>
        <Field label="Email"><input type="email" className={`${input} bg-neutral-50 text-neutral-500`} value={form.email} readOnly title="Your account email. Emails about your application go here." /></Field>
        <Field label="Phone" optional><input className={input} value={form.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
        <Field label="What kind of seller are you?">
          <select className={input} value={form.seller_type} onChange={(e) => set("seller_type", e.target.value)}>
            <option value="">Choose…</option>
            {SELLER_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </Field>
        <Field label="What you sell" optional><input className={input} placeholder="For example: post-war painting, Victorian jewelry" value={form.specialty} onChange={(e) => set("specialty", e.target.value)} /></Field>
        <Field label="Typical value of an item" optional>
          <select className={input} value={form.value_range} onChange={(e) => set("value_range", e.target.value)}>
            <option value="">Choose…</option>
            {VALUE_RANGES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Anything else we should know" optional>
        <textarea rows={4} className={`${input} h-auto py-2`} placeholder="Your business, where you sell now, a website" value={form.message} onChange={(e) => set("message", e.target.value)} />
      </Field>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={loading} className={btnDark}>{loading ? "Sending…" : "Send application"}</button>
    </form>
  );
}

export default function SellWithUs() {
  return (
    <div className="bg-white">
      <section className="border-b border-neutral-200">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-16 md:py-24">
          <h1 className="text-4xl md:text-5xl font-semibold tracking-tight text-neutral-900">Sell with us</h1>
          <p className="mt-4 max-w-2xl text-lg text-neutral-600 leading-relaxed">
            For galleries, auction houses, dealers and estates. You set the prices and the timing, buyers pay you directly, and listing is free.
          </p>
          <a href="#apply" className={`${btnDark} mt-8`}>Apply to sell</a>
        </div>
      </section>

      <section className="border-b border-neutral-200">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-14">
          <h2 className="text-xl font-semibold text-neutral-900">Why sell here</h2>
          <dl className="mt-6 grid gap-x-12 gap-y-8 md:grid-cols-2">
            {WHY.map(([t, d]) => (
              <div key={t}>
                <dt className="font-medium text-neutral-900">{t}</dt>
                <dd className="mt-1 text-neutral-600 leading-relaxed">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="border-b border-neutral-200 bg-neutral-50">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-14">
          <h2 className="text-xl font-semibold text-neutral-900">How selling works</h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-4">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="rounded-xl border border-neutral-200 bg-white p-5">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-neutral-300 text-sm font-medium">{i + 1}</span>
                <p className="mt-3 font-medium text-neutral-900">{t}</p>
                <p className="mt-1 text-sm text-neutral-600 leading-relaxed">{d}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 max-w-2xl text-neutral-600 leading-relaxed">
            <span className="font-medium text-neutral-900">What it costs you:</span> nothing to list. The buyer pays Everything Valuable a service fee of 10% plus $30, and half of that comes off your invoice as a credit to them. On a $1,000 sale you invoice $935. <Link to="/pricing" className="underline underline-offset-2">Pricing and fees</Link>
          </p>
        </div>
      </section>

      <section id="apply" className="scroll-mt-24">
        <div className="max-w-3xl mx-auto px-4 md:px-6 py-14">
          <h2 className="text-xl font-semibold text-neutral-900">Apply to sell</h2>
          <p className="mt-2 mb-6 text-neutral-600">We review every seller before their items go up.</p>
          <ApplyForm />
        </div>
      </section>
    </div>
  );
}
