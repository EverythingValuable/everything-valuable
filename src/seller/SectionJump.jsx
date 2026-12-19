// Jump links for a long form. On a wide screen it's a list in the sticky side column; on a narrow one it's a row
// of chips that stays at the top. The section in view is marked, and a dot shows a section that still needs something.
import React, { useEffect, useState } from "react";

const card = (id) => document.getElementById(id)?.closest("[aria-labelledby]") || document.getElementById(id);
const go = (id) => card(id)?.scrollIntoView({ behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });

export function useSectionInView(ids) {
  const [current, setCurrent] = useState(ids[0]);
  useEffect(() => {
    const els = ids.map(card).filter(Boolean);
    if (!els.length || !("IntersectionObserver" in window)) return;
    const seen = new Map();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) seen.set(e.target.getAttribute("aria-labelledby") || e.target.id, e.isIntersecting ? e.intersectionRatio : 0);
      // The first section that is on screen, top to bottom
      const first = ids.find((id) => (seen.get(id) || 0) > 0);
      if (first) setCurrent(first);
    }, { rootMargin: "-80px 0px -55% 0px", threshold: [0, 0.01, 0.5, 1] });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [ids.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  return current;
}

// sections: [{ id, label, todo }] where todo is true when the section still needs something
export default function SectionJump({ sections, variant = "side" }) {
  const current = useSectionInView(sections.map((s) => s.id));
  if (variant === "top") {
    return (
      <nav aria-label="Jump to a section" className="sticky top-14 z-20 -mx-1 flex gap-1.5 overflow-x-auto bg-[#f4f2ec]/95 md:top-11 px-1 py-2 backdrop-blur lg:hidden">
        {sections.map((s) => (
          <button key={s.id} type="button" onClick={() => go(s.id)} aria-current={current === s.id ? "true" : undefined}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium ${current === s.id ? "border-[#171717] bg-[#171717] text-white" : "border-[#e4e1d8] bg-white text-[#404040]"}`}>
            {s.label}{s.todo && <span className="h-1.5 w-1.5 rounded-full bg-[#d97706]" aria-label="needs attention" />}
          </button>
        ))}
      </nav>
    );
  }
  return (
    <nav aria-label="Jump to a section" className="hidden rounded-[14px] border border-[#e4e1d8] bg-white p-3 lg:block">
      <p className="m-0 px-2 pb-1.5 text-xs font-medium uppercase tracking-wider text-[#6b6b6b]">Jump to</p>
      <ul className="m-0 list-none p-0">
        {sections.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => go(s.id)} aria-current={current === s.id ? "true" : undefined}
              className={`flex w-full items-center justify-between gap-2 rounded-[8px] px-2 py-1.5 text-left text-sm ${current === s.id ? "bg-[#f5f5f4] font-semibold text-[#171717]" : "text-[#404040] hover:bg-[#faf9f6]"}`}>
              <span>{s.label}</span>
              {s.todo && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#d97706]" aria-label="needs attention" />}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
