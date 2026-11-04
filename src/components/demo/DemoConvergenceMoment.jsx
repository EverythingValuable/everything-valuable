import React from "react";
import { motion } from "framer-motion";

const fmt = (n) => `$${Math.round(n).toLocaleString("en-US")}`;

// Two short lines, one stepping down and one stepping up, meeting at a single point.
function ConvergenceGraphic() {
  return (
    <svg width="88" height="40" viewBox="0 0 88 40" fill="none" aria-hidden="true" className="text-white">
      <path d="M2 6 H22 V16 H38 V26 H54" stroke="currentColor" strokeWidth="1.5" />
      <path d="M86 34 H70 V26 H54" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="54" cy="26" r="7" fill="currentColor" opacity="0.22" />
      <circle cx="54" cy="26" r="3" fill="currentColor" />
    </svg>
  );
}

export default function DemoConvergenceMoment({ outcome, price, highest }) {
  const above = outcome === "above";
  // The declining price converges AT the highest offer — that offer is the sale price.
  const salePrice = highest > 0 ? Math.min(price, highest) : price;

  return (
    <div className="relative overflow-hidden bg-primary text-primary-foreground">
      {/* single flash as the price locks */}
      <motion.div
        initial={{ opacity: 0.45 }}
        animate={{ opacity: 0 }}
        transition={{ duration: 0.9, ease: "easeOut" }}
        className="absolute inset-0 bg-white pointer-events-none"
      />
      <div className="relative px-6 py-8 flex flex-col items-center text-center">
        <ConvergenceGraphic />
        <p className="mt-5 text-[10px] font-bold uppercase tracking-[0.3em] text-white/70">
          {above ? "Converged — sold" : "Converged — below reserve"}
        </p>
        <motion.p
          initial={{ scale: 1.07, opacity: 0.5 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="font-price text-5xl md:text-6xl font-bold leading-none tabular-nums text-white mt-3"
        >
          {fmt(salePrice)}
        </motion.p>
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/60 mt-3">
          {above ? "Sale price — the highest offer" : "Meeting price — the highest offer"}
        </p>
        <p className="text-sm leading-relaxed text-white/85 mt-4 max-w-[36ch]">
          {above
            ? "The declining price reached the highest offer, and the sale concludes at that offer."
            : "The declining price reached the highest offer below the confidential reserve. The seller now accepts or declines."}
        </p>
      </div>
    </div>
  );
}