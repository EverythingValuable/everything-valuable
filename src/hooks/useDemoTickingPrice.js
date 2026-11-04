import { useEffect, useRef, useState } from "react";

// The real Pri$ometer never sits still — demo prices need the same continuous decline
// so the last four decimals trickle instead of sitting frozen on zeros.
export default function useDemoTickingPrice(demoPrice, live) {
  const [clock, setClock] = useState(null);
  const baseRef = useRef({ price: demoPrice, at: Date.now() });

  useEffect(() => {
    if (demoPrice == null) return undefined;
    baseRef.current = { price: demoPrice, at: Date.now() };
    const snap = (price) => ({ price, cents: Math.floor((price % 1) * 10000) });
    setClock(snap(demoPrice));
    if (!live) return undefined;

    const rate = Math.max(0.02, demoPrice * 0.00002); // dollars per second
    const id = setInterval(() => {
      const elapsed = (Date.now() - baseRef.current.at) / 1000;
      setClock(snap(Math.max(1, baseRef.current.price - rate * elapsed)));
    }, 60);
    return () => clearInterval(id);
  }, [demoPrice, live]);

  return demoPrice == null ? null : clock;
}