import React from "react";
import { Truck, MapPin } from "lucide-react";
import ReactMarkdown from "react-markdown";

// Honest delivery info: where the lot ships from, and that the seller quotes shipping after the sale.
// (The old box showed a made-up buyer address and a fixed $650 demo quote.)
export default function DeliveryOptions({ item }) {
  return (
    <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 md:p-6 space-y-3">
      <div className="flex items-center gap-2">
        <Truck className="w-4 h-4 text-neutral-700" />
        <span className="text-[15px] font-semibold text-neutral-900">Delivery</span>
      </div>
      {item.display_location && (
        <p className="flex items-center gap-1.5 text-sm text-neutral-700">
          <MapPin className="w-4 h-4 text-neutral-400" /> Ships from {item.display_location}
        </p>
      )}
      {item.shipping_notes ? (
        <div className="text-sm text-neutral-600 leading-relaxed prose prose-sm max-w-none">
          <ReactMarkdown>{item.shipping_notes}</ReactMarkdown>
        </div>
      ) : (
        <p className="text-sm text-neutral-600 leading-relaxed">
          The seller quotes shipping after the sale. Ask the seller below about pickup or delivery options.
        </p>
      )}
    </div>
  );
}
