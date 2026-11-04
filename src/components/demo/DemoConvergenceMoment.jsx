import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";

const fmt = (n) => `$${Math.round(n).toLocaleString("en-US")}`;

function MergePanel({ label, value, direction }) {
  return (
    <motion.div
      initial={{ x: 0, opacity: 1, scale: 1 }}
      animate={{ x: direction * 36, opacity: 0, scale: 0.86 }}
      transition={{ duration: 0.8, ease: "easeIn" }}
      className="flex-1 min-w-0 border border-border bg-card px-4 py-3"
    >
      <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground truncate">{label}</p>
      <p className="font-price text-xl font-bold text-foreground tabular-nums mt-0.5">{fmt(value)}</p>
    </motion.div>
  );
}

// The two panels merge into one card, the price stops moving, and the sale price lands.
export default function DemoConvergenceMoment({ outcome, price, highest }) {
  const above = outcome === "above";
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setRevealed(true), 850);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!revealed || !above) return;
    confetti({
      particleCount: 90,
      spread: 75,
      startVelocity: 34,
      origin: { y: 0.55 },
      colors: ["#d60a1b", "#0a0a0a", "#fafafa", "#737373"],
    });
  }, [revealed, above]);

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="relative min-h-[200px]">
        <motion.div
          animate={{ opacity: revealed ? 0 : 1 }}
          transition={{ duration: 0.2 }}
          className="absolute inset-0 flex items-center gap-2 px-5"
        >
          <MergePanel label="PRI$OMETER™ price" value={price} direction={1} />
          <MergePanel label="Highest offer" value={highest} direction={-1} />
        </motion.div>

        {revealed && (
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 flex flex-col items-center justify-center text-center px-5 py-6"
          >
            <span className={`text-[10px] font-bold uppercase tracking-[0.25em] ${above ? "text-primary" : "text-amber-600"}`}>
              {above ? "Full stop — converged" : "Converged below reserve"}
            </span>
            <p className="font-price text-4xl md:text-5xl font-bold text-foreground tabular-nums mt-2">
              {fmt(price)}
            </p>
            <p className="text-sm font-bold text-foreground mt-2">
              {above ? "Congratulations." : "Awaiting the seller's decision."}
            </p>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed max-w-[36ch]">
              {above
                ? `The declining price met the highest offer at ${fmt(price)} — sold at that price.`
                : `The price met the highest offer at ${fmt(price)}, below the confidential reserve. The seller now accepts or declines.`}
            </p>
          </motion.div>
        )}
      </div>
    </div>
  );
}