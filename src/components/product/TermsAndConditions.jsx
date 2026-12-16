import React, { useState } from "react";
import { ChevronDown, ChevronUp, AlertCircle } from "lucide-react";

export default function TermsAndConditions({ terms, isExpanded = false, onAgree = null }) {
  const [expanded, setExpanded] = useState(isExpanded);

  if (!terms) return null;

  return (
    <div className="border-t border-neutral-100 pt-4">
      <button
        onClick={() => setExpanded(e => !e)}
        className="w-full flex items-center justify-between text-left"
      >
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-neutral-700" />
          <span className="text-[15px] font-semibold text-neutral-900">Seller terms</span>
        </div>
        {expanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
      </button>

      {expanded && (
        <div className="pt-3">
          <div className="prose prose-sm max-w-none text-sm text-foreground leading-relaxed">
            <div className="whitespace-pre-wrap text-muted-foreground">{terms}</div>
          </div>
        </div>
      )}
    </div>
  );
}