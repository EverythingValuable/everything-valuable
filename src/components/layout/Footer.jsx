import React from "react";
import { Link } from "react-router-dom";

const EMAIL = "info@everythingvaluable.com";

const COLUMNS = [
  { title: "Buy", links: [["Browse", "/browse"], ["How it works", "/how-it-works"], ["Fees", "/pricing"]] },
  { title: "Sell", links: [["Sell with us", "/sell"], ["Seller sign in", "/seller"]] },
  { title: "Help", links: [["Contact", `mailto:${EMAIL}`], ["Buying rules", "/terms"], ["Privacy", "/privacy"]] },
];

const linkClass = "text-sm text-background/70 hover:text-background transition-colors";

export default function Footer() {
  return (
    <footer className="bg-foreground text-background">
      <div className="max-w-7xl mx-auto px-6 pt-10 pb-20 md:pb-6">
        <div className="flex flex-col gap-8 md:flex-row md:justify-between">
          <div className="max-w-xs">
            <p className="text-base font-semibold">Everything Valuable</p>
            <p className="mt-2 text-sm text-background/60 leading-relaxed">
              Art, antiques, jewelry and design from verified sellers.
            </p>
          </div>
          <nav className="grid grid-cols-3 gap-8 md:gap-16" aria-label="Footer">
            {COLUMNS.map((col) => (
              <div key={col.title}>
                <p className="text-xs font-semibold uppercase tracking-wider text-background/40">{col.title}</p>
                <ul className="mt-3 space-y-2">
                  {col.links.map(([label, to]) => (
                    <li key={label}>
                      {to.startsWith("mailto:")
                        ? <a href={to} className={linkClass}>{label}</a>
                        : <Link to={to} className={linkClass}>{label}</Link>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-8 pt-5 border-t border-background/10 flex flex-col gap-2 md:flex-row md:justify-between text-xs text-background/40">
          <p>© {new Date().getFullYear()} Everything Valuable. PRI$OMETER™ is a trademark of Everything Valuable.</p>
          <a href={`mailto:${EMAIL}`} className="hover:text-background transition-colors">{EMAIL}</a>
        </div>
      </div>
    </footer>
  );
}
