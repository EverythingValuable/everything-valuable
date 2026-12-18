import React from "react";

// The PRI$OMETER price and the high bid as two rows of number tiles. Digits that match,
// reading from the left, lock in red. When every digit matches, the lot sells.
const digitsOf = (n, width) => String(Math.round(n)).padStart(width, " ").split("");

export function lockedCount(price, bid) {
  const width = String(Math.round(Math.max(price, bid))).length;
  const p = digitsOf(price, width), b = digitsOf(bid, width);
  let i = 0;
  while (i < width && p[i] === b[i]) i++;
  return { locked: i, width };
}

function Row({ label, value, width, locked, strong }) {
  const digits = digitsOf(value, width);
  return (
    <div className="flex items-center gap-2 sm:gap-3">
      <span className="w-20 sm:w-24 shrink-0 text-right text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-neutral-500">{label}</span>
      <span className="text-xl sm:text-2xl font-semibold text-neutral-400">$</span>
      <div className="flex items-center gap-1 sm:gap-1.5">
        {digits.map((d, i) => {
          const comma = (width - i) % 3 === 0 && i > 0;
          const isLocked = i < locked;
          const tile = strong
            ? (isLocked ? "bg-primary text-white" : "bg-neutral-900 text-white")
            : (isLocked ? "bg-red-50 text-primary" : "bg-neutral-100 text-neutral-700");
          return (
            <React.Fragment key={i}>
              {comma && <span className="text-lg font-semibold text-neutral-400 -mx-0.5">,</span>}
              <span className={`inline-flex h-11 w-8 sm:h-14 sm:w-11 items-center justify-center rounded-lg text-xl sm:text-3xl font-semibold tabular-nums transition-colors duration-300 ${tile} ${d === " " ? "opacity-0" : ""}`}>
                {d}
              </span>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

export default function DigitMeter({ price, bid }) {
  const { locked, width } = lockedCount(price, bid);
  const sold = Math.round(price) <= Math.round(bid);
  return (
    <div className="flex flex-col items-center gap-3" role="img"
      aria-label={sold ? `Price meets the high bid at $${Math.round(bid).toLocaleString("en-US")}` : `PRI$OMETER $${Math.round(price).toLocaleString("en-US")}, high bid $${Math.round(bid).toLocaleString("en-US")}, ${locked} of ${width} digits match`}>
      <Row label="PRI$OMETER" value={price} width={width} locked={sold ? width : locked} strong />
      <Row label="High bid" value={bid} width={width} locked={sold ? width : locked} />
      <p className="text-xs text-neutral-500">{sold ? "Every digit matches" : `${locked} of ${width} digits match`}</p>
    </div>
  );
}
