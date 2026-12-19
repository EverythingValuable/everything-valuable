import React from "react";
import { Link } from "react-router-dom";
import { BUYING_RULES, EV_TERMS_VERSION } from "@/lib/terms";

// Everything Valuable's buying rules. Each seller adds their own terms of sale on their lots.
export default function Terms() {
  const updated = new Date(`${EV_TERMS_VERSION}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  return (
    <div className="max-w-2xl mx-auto px-6 py-16 md:py-20">
      <h1 className="font-serif text-3xl md:text-4xl font-semibold text-neutral-900">Buying rules</h1>
      <p className="mt-3 text-sm text-neutral-500">Last updated {updated}</p>
      <p className="mt-6 text-neutral-700 leading-relaxed">
        You agree to these rules, and to the seller's own terms of sale, before you bid on an item or use Make It Mine.
        Each seller's terms are on their item pages and their storefront.
      </p>
      <ol className="mt-8 space-y-4 list-decimal pl-5 text-neutral-800 leading-relaxed">
        {BUYING_RULES.map((r) => <li key={r} className="pl-1">{r}</li>)}
      </ol>
      <p className="mt-10 text-sm text-neutral-500">
        Questions? See <Link to="/how-it-works" className="text-neutral-900 underline underline-offset-2">how it works</Link> or <Link to="/pricing" className="text-neutral-900 underline underline-offset-2">pricing</Link>.
      </p>
    </div>
  );
}
