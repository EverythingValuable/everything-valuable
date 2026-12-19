import React, { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Menu, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import RoleGuard from "@/components/auth/RoleGuard";
import { useInvoices, useItems, useMe, useMessages, useProfile, threadsOf } from "./data";
import { priceProblem, LIVE, feeHeld, saleCancelled } from "./lib";

// The seller workspace: one sidebar for every screen, the page on the right.
export function useCounts() {
  const { data: me } = useMe();
  const { data: items = [] } = useItems();
  const { data: messages = [] } = useMessages();
  const { data: invoices = [] } = useInvoices();
  const offers = items.filter((i) => i.status === "pending_review").length + items.filter((i) => feeHeld(i) || saleCancelled(i)).length
    + invoices.filter((v) => v.status === "payment_reported").length;
  const replies = threadsOf(messages, me?.email).filter((t) => t.needsReply).length;
  const prices = items.filter((i) => (LIVE.includes(i.status) || i.status === "scheduled") && priceProblem(i)).length;
  return { total: items.length, offers, replies, prices, needs: offers + replies + prices };
}

function Sidebar({ onNavigate }) {
  const { data: profile } = useProfile();
  const { data: me } = useMe();
  const c = useCounts();
  const nav = [
    { to: "/seller", label: "Today", end: true, count: c.needs || null, urgent: true },
    { to: "/seller/inventory", label: "Inventory", count: c.total || null },
    { to: "/seller/results", label: "Results", count: c.offers || null, urgent: true },
    { to: "/seller/consignment", label: "Consignment" },
    { to: "/seller/messages", label: "Messages", count: c.replies || null, urgent: true },
    { to: "/seller/analytics", label: "Analytics" },
    { to: "/seller/account", label: "Account" },
  ];
  return (
    <aside className="flex min-h-full flex-col gap-[22px] bg-white px-3.5 py-5 text-[#171717]">
      <Link to="/seller" onClick={onNavigate} className="flex items-center gap-2.5 px-1.5 text-[#171717] no-underline">
        <img src="/icon-192.png" alt="" className="h-8 w-8 shrink-0" />
        <span className="flex min-w-0 flex-col">
          <span className="text-sm font-semibold">Everything Valuable</span>
          <span className="truncate text-xs text-[#6b6b6b]">{profile?.display_name || me?.full_name || "Your gallery"}</span>
        </span>
      </Link>
      <Link to="/seller/add" onClick={onNavigate} className="flex h-11 items-center justify-center gap-2 rounded-[10px] bg-[#D60A1B] text-sm font-semibold text-white no-underline hover:bg-[#b4091a]">
        <Plus className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" /> Add items
      </Link>
      <nav aria-label="Seller" className="flex flex-col gap-0.5">
        {nav.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} onClick={onNavigate}
            className={({ isActive }) => cn("flex h-10 items-center justify-between rounded-lg px-2.5 text-sm no-underline transition-colors",
              isActive ? "bg-[#f5f5f4] font-semibold text-[#171717]" : "font-medium text-[#525252] hover:bg-[#fafaf9] hover:text-[#171717]")}>
            <span>{n.label}</span>
            {n.count != null && (
              <span className={cn("flex h-5 min-w-[22px] items-center justify-center rounded-[10px] px-1.5 text-xs font-semibold tabular-nums",
                n.urgent ? "bg-[#fdecee] text-[#b4091a]" : "bg-[#f5f5f4] text-[#525252]")}>{n.count}</span>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-0.5 border-t border-[#e7e5e4] pt-3.5">
        <Link to={me?.email ? `/seller/profile?seller=${encodeURIComponent(me.email)}` : "/seller/profile"} onClick={onNavigate} className="flex h-9 items-center px-2.5 text-[13px] text-[#525252] no-underline hover:text-[#171717]">View my storefront</Link>
        <Link to="/" className="flex h-9 items-center px-2.5 text-[13px] text-[#525252] no-underline hover:text-[#171717]">Back to the marketplace</Link>
      </div>
    </aside>
  );
}

function ShellInner() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { data: me } = useMe();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className="flex min-h-screen bg-[#f5f5f4] font-sans text-[#171717]">
      <div className="sticky top-0 hidden h-screen w-60 shrink-0 overflow-y-auto border-r border-[#e7e5e4] bg-white md:block">
        <Sidebar />
      </div>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Seller menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/30" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64 overflow-y-auto border-r border-[#e7e5e4] bg-white">
            <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="absolute right-3 top-4 flex h-8 w-8 items-center justify-center rounded-lg text-[#525252] hover:bg-[#f5f5f4]"><X className="h-4 w-4" /></button>
            <Sidebar onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
      <div className="min-w-0 flex-1">
        {me?.is_test && (
          <div className="bg-amber-100 px-4 py-1 text-center text-xs font-medium text-amber-900">
            Test account: your lots are only seen by test accounts, and they run fast (an hour passes in a minute).
          </div>
        )}
        <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#e7e5e4] bg-white px-4 md:hidden">
          <button type="button" aria-label="Open menu" onClick={() => setOpen(true)} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[#f5f5f4]"><Menu className="h-5 w-5" /></button>
          <span className="text-sm font-semibold">Everything Valuable</span>
          <Link to="/seller/add" aria-label="Add items" className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#D60A1B] text-white"><Plus className="h-4 w-4" /></Link>
        </div>
        <main className={cn("mx-auto flex w-full flex-col gap-6 px-4 pb-14 pt-6 sm:px-6 md:px-10 md:pt-8", WIDE.some((w) => pathname.startsWith(w)) ? "max-w-[1760px]" : "max-w-[1320px]")}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

// Table-heavy pages get the whole screen on wide monitors
const WIDE = ["/seller/import", "/seller/inventory"];

export default function SellerShell() {
  return (
    <RoleGuard allowedRoles={["seller", "admin", "super_admin"]} redirectTo="/seller-access">
      <ShellInner />
    </RoleGuard>
  );
}
