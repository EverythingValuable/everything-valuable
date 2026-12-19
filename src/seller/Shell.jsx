import React, { useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { ArrowLeft, BarChart3, Gavel, Home, Menu, MessageSquare, Package, Plus, Settings, Store, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import RoleGuard from "@/components/auth/RoleGuard";
import { useInvoices, useItems, useMe, useMessages, useProfile, threadsOf } from "./data";
import ItemListPanel from "./ItemListPanel";
import { priceProblem, LIVE, feeHeld, saleCancelled } from "./lib";

// The seller workspace: a strip of areas on the left, a list beside it where a list helps, the page on the right.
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

const NAV = [
  { to: "/seller", label: "Today", icon: Home, end: true, key: "needs", urgent: true },
  { to: "/seller/inventory", label: "Inventory", icon: Package, also: ["/seller/item", "/seller/import", "/seller/add"] },
  { to: "/seller/results", label: "Results", icon: Gavel, key: "offers", urgent: true, also: ["/seller/invoice"] },
  { to: "/seller/consignment", label: "Consign", full: "Consignment", icon: Users },
  { to: "/seller/messages", label: "Messages", icon: MessageSquare, key: "replies", urgent: true },
  { to: "/seller/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/seller/account", label: "Account", icon: Settings },
];
const isOn = (n, pathname) => (n.end ? pathname === n.to : pathname.startsWith(n.to)) || (n.also || []).some((a) => pathname.startsWith(a));

// The thin strip on the far left: one icon and one word for each area
function Strip() {
  const { pathname } = useLocation();
  const { data: me } = useMe();
  const c = useCounts();
  const link = "flex w-full flex-col items-center gap-1 rounded-[10px] px-1 py-2 text-[11px] leading-none no-underline transition-colors";
  return (
    <aside className="flex h-full w-[76px] flex-col items-center gap-1 px-2 py-3 text-[#5f5f5f]">
      <Link to="/seller" aria-label="Everything Valuable, Today" className="mb-1 flex h-10 w-10 items-center justify-center"><img src="/icon-192.png" alt="" className="h-8 w-8" /></Link>
      <Link to="/seller/add" className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-[#171717] text-white hover:bg-black" aria-label="Add items" title="Add items"><Plus className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" /></Link>
      <nav aria-label="Seller" className="flex w-full flex-col gap-0.5">
        {NAV.map((n) => {
          const on = isOn(n, pathname);
          const count = n.key ? c[n.key] : 0;
          return (
            <Link key={n.to} to={n.to} aria-current={on ? "page" : undefined} title={n.full || n.label}
              className={cn(link, on ? "bg-white font-semibold text-[#171717] shadow-[0_0_0_1px_#e5e5e5]" : "font-medium hover:bg-[#ececec] hover:text-[#171717]")}>
              <span className="relative">
                <n.icon className="h-[18px] w-[18px]" strokeWidth={on ? 2.2 : 1.8} aria-hidden="true" />
                {count > 0 && <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#D60A1B] px-1 text-[10px] font-semibold text-white">{count > 99 ? "99+" : count}<span className="sr-only"> waiting</span></span>}
              </span>
              <span>{n.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto flex w-full flex-col gap-0.5">
        <Link to={me?.email ? `/seller/profile?seller=${encodeURIComponent(me.email)}` : "/seller/profile"} title="View my storefront" className={cn(link, "font-medium hover:bg-[#ececec] hover:text-[#171717]")}><Store className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" /><span>Storefront</span></Link>
        <Link to="/" title="Back to the marketplace" className={cn(link, "font-medium hover:bg-[#ececec] hover:text-[#171717]")}><ArrowLeft className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" /><span>Site</span></Link>
      </div>
    </aside>
  );
}

// The full-name menu for phones, where the strip doesn't fit
function Drawer({ onNavigate }) {
  const { pathname } = useLocation();
  const { data: profile } = useProfile();
  const { data: me } = useMe();
  const c = useCounts();
  return (
    <div className="flex min-h-full flex-col gap-4 px-3.5 py-5 text-[#171717]">
      <Link to="/seller" onClick={onNavigate} className="flex items-center gap-2.5 px-1.5 text-[#171717] no-underline">
        <img src="/icon-192.png" alt="" className="h-8 w-8 shrink-0" />
        <span className="flex min-w-0 flex-col"><span className="text-sm font-semibold">Everything Valuable</span><span className="truncate text-xs text-[#8a8a8a]">{profile?.display_name || me?.full_name || "Your gallery"}</span></span>
      </Link>
      <nav aria-label="Seller" className="flex flex-col gap-0.5">
        {NAV.map((n) => {
          const on = isOn(n, pathname);
          const count = n.key ? c[n.key] : 0;
          return (
            <Link key={n.to} to={n.to} onClick={onNavigate} aria-current={on ? "page" : undefined}
              className={cn("flex h-11 items-center gap-3 rounded-[10px] px-2.5 text-sm no-underline", on ? "bg-white font-semibold shadow-[0_0_0_1px_#e5e5e5]" : "font-medium text-[#404040]")}>
              <n.icon className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" /><span className="flex-1">{n.full || n.label}</span>
              {count > 0 && <span className="flex h-5 min-w-[22px] items-center justify-center rounded-full bg-[#fdecee] px-1.5 text-xs font-semibold text-[#b4091a]">{count}</span>}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto flex flex-col border-t border-[#e5e5e5] pt-3 text-[13px]">
        <Link to={me?.email ? `/seller/profile?seller=${encodeURIComponent(me.email)}` : "/seller/profile"} onClick={onNavigate} className="flex h-9 items-center px-2.5 text-[#5f5f5f] no-underline">View my storefront</Link>
        <Link to="/" className="flex h-9 items-center px-2.5 text-[#5f5f5f] no-underline">Back to the marketplace</Link>
      </div>
    </div>
  );
}

// Where you are, across the top: Inventory / the item's name
function usePath() {
  const { pathname } = useLocation();
  const { data: items = [] } = useItems();
  const { data: profile } = useProfile();
  const area = NAV.find((n) => !n.end && isOn(n, pathname)) || NAV[0];
  const parts = [{ label: profile?.display_name || "Seller", to: "/seller" }, { label: area.full || area.label, to: area.to }];
  const m = pathname.match(/^\/seller\/item\/(.+)$/);
  if (m) parts.push({ label: m[1] === "new" ? "New item" : items.find((i) => i.id === m[1])?.title || "Item" });
  else if (pathname.startsWith("/seller/import")) parts.push({ label: "Bring items over" });
  else if (pathname.startsWith("/seller/add")) parts.push({ label: "Add items" });
  else if (pathname.startsWith("/seller/invoice")) parts.push({ label: "Invoice" });
  if (pathname === "/seller") parts.pop();
  return { parts, itemId: m && m[1] !== "new" ? m[1] : m ? "new" : null };
}

function ShellInner() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { data: me } = useMe();
  const { parts, itemId } = usePath();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className="flex min-h-screen bg-[#f6f6f6] font-sans text-[#171717]">
      <div className="sticky top-0 hidden h-screen shrink-0 overflow-y-auto border-r border-[#e5e5e5] md:block"><Strip /></div>
      {itemId && (
        <div className="sticky top-0 hidden h-screen w-[280px] shrink-0 border-r border-[#e5e5e5] xl:block"><ItemListPanel activeId={itemId} /></div>
      )}
      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Seller menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/30" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64 overflow-y-auto border-r border-[#e5e5e5] bg-[#f6f6f6]">
            <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="absolute right-3 top-4 flex h-8 w-8 items-center justify-center rounded-lg text-[#525252] hover:bg-[#ececec]"><X className="h-4 w-4" /></button>
            <Drawer onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
      <div className="min-w-0 flex-1">
        {me?.is_test && (
          <div className="bg-amber-100 px-4 py-1 text-center text-xs font-medium text-amber-900">
            Test account: your items are only seen by test accounts, and they run fast (an hour passes in a minute).
          </div>
        )}
        <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#e5e5e5] bg-[#f6f6f6] px-4 md:hidden">
          <button type="button" aria-label="Open menu" onClick={() => setOpen(true)} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[#ececec]"><Menu className="h-5 w-5" /></button>
          <span className="text-sm font-semibold">Everything Valuable</span>
          <Link to="/seller/add" aria-label="Add items" className="flex h-9 w-9 items-center justify-center rounded-full bg-[#171717] text-white"><Plus className="h-4 w-4" /></Link>
        </div>
        <nav aria-label="You are here" className="sticky top-0 z-30 hidden h-11 items-center gap-2 border-b border-[#e5e5e5] bg-[#f6f6f6]/95 px-6 text-[13px] backdrop-blur md:flex md:px-10">
          {parts.map((p, i) => (
            <React.Fragment key={i}>
              {i > 0 && <span className="text-[#b5b5b5]" aria-hidden="true">/</span>}
              {p.to && i < parts.length - 1 ? <Link to={p.to} className="shrink-0 font-medium text-[#5f5f5f] no-underline hover:text-[#171717]">{p.label}</Link>
                : <span className="truncate font-semibold text-[#171717]" aria-current="page">{p.label}</span>}
            </React.Fragment>
          ))}
        </nav>
        <main className={cn("mx-auto flex w-full flex-col gap-6 px-4 pb-14 pt-6 sm:px-6 md:px-10 md:pt-7", WIDE.some((w) => pathname.startsWith(w)) ? "max-w-[1760px]" : "max-w-[1320px]")}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

// Table-heavy pages get the whole screen on wide monitors
const WIDE = ["/seller/import", "/seller/inventory", "/seller/item"];

export default function SellerShell() {
  return (
    <RoleGuard allowedRoles={["seller", "admin", "super_admin"]} redirectTo="/sell">
      <ShellInner />
    </RoleGuard>
  );
}
