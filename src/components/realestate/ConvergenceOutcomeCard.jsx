import React from "react";
import { CheckCircle2, Clock } from "lucide-react";

export default function ConvergenceOutcomeCard({ outcome, price }) {
  const above = outcome === "above";

  return (
    <div className="rounded-xl border border-border bg-card p-6 space-y-4">
      <div className="flex items-center gap-2">
        {above ? (
          <CheckCircle2 className="w-5 h-5 text-primary" />
        ) : (
          <Clock className="w-5 h-5 text-amber-600" />
        )}
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Converged
        </span>
      </div>

      <p className="font-price text-3xl font-semibold text-foreground">
        ${Math.round(price).toLocaleString("en-US")}
      </p>

      <p className="text-sm text-muted-foreground leading-relaxed">
        {above
          ? "This offer meets the reserve — the purchase option process begins."
          : "This offer is below the reserve — it has been sent to the seller to accept or decline."}
      </p>
    </div>
  );
}