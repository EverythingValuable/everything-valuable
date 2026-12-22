// The admin workspace, laid out like the seller's: a thin strip of areas on the far left, that area's pages
// in a panel beside it, a path across the top, and the page on the right.
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, DollarSign, LayoutDashboard, LifeBuoy, Settings, Store } from 'lucide-react';
import { base44 } from '@/api/base44Client';

const AREAS = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard, pages: [
    { label: 'Overview', path: '/admin' },
    { label: 'Marketplace health', path: '/admin/health' },
    { label: 'Activity log', path: '/admin/activity' },
  ] },
  { key: 'market', label: 'Market', full: 'Marketplace', icon: Store, pages: [
    { label: 'Seller approvals', path: '/admin/sellers', badge: 'sellers' },
    { label: 'Users', path: '/admin/users' },
    { label: 'Listings', path: '/admin/listings' },
    { label: 'Transactions', path: '/admin/transactions' },
    { label: 'Invoices', path: '/admin/invoices' },
  ] },
  { key: 'money', label: 'Money', icon: DollarSign, pages: [
    { label: 'Fees', path: '/admin/fees' },
    { label: 'Revenue', path: '/admin/revenue' },
    { label: 'Payouts', path: '/admin/payouts' },
  ] },
  { key: 'support', label: 'Support', full: 'Trust and support', icon: LifeBuoy, pages: [
    { label: 'Support tickets', path: '/admin/support', badge: 'tickets' },
    { label: 'Disputes', path: '/admin/disputes', badge: 'disputes' },
    { label: 'Risk flags', path: '/admin/risk' },
  ] },
  { key: 'system', label: 'System', icon: Settings, pages: [
    { label: 'Settings', path: '/admin/settings' },
    { label: 'Admin roles', path: '/admin/roles' },
  ] },
];
const onPage = (p, pathname) => pathname === p.path || (p.path !== '/admin' && pathname.startsWith(p.path + '/'));

function useBadges() {
  const { data } = useQuery({
    queryKey: ['admin-badge-counts'],
    queryFn: async () => {
      const [apps, open] = await Promise.all([
        base44.entities.SellerApplication.filter({ application_status: 'pending' }),
        base44.entities.SupportTicket.filter({ status: 'open' }),
      ]);
      const disputes = open.filter((t) => t.category === 'dispute').length;
      return { sellers: apps.length, disputes, tickets: open.length - disputes };
    },
    refetchInterval: 30000,
  });
  return data || {};
}

const Count = ({ n, className = '' }) => (n > 0 ? (
  <span className={`flex h-4 min-w-4 items-center justify-center rounded-full bg-[#D60A1B] px-1 text-[10px] font-semibold text-white ${className}`}>{n > 99 ? '99+' : n}<span className="sr-only"> waiting</span></span>
) : null);

export default function AdminShell({ children, pageTitle, pageSubtitle }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const badges = useBadges();
  // Only admins get in. The server guards the data as well; this keeps everyone else out of the screens.
  const { data: me, isLoading } = useQuery({ queryKey: ['admin-me'], queryFn: () => base44.auth.me().catch(() => null), staleTime: 60000 });
  if (isLoading) return <div className="p-10 text-sm text-muted-foreground">Loading…</div>;
  if (!me) return <Navigate to={`/login?next=${encodeURIComponent(pathname)}`} replace />;
  if (!['admin', 'super_admin'].includes(me.role)) {
    return (
      <div className="mx-auto max-w-md p-10 text-center">
        <h1 className="text-xl font-semibold">Admins only</h1>
        <p className="mt-2 text-sm text-muted-foreground">You're signed in as {me.email}, which isn't an admin account.</p>
        <a href="/" className="mt-4 inline-block text-sm underline">Back to the site</a>
      </div>
    );
  }

  const area = AREAS.find((a) => a.pages.some((p) => onPage(p, pathname))) || AREAS[0];
  const page = area.pages.find((p) => onPage(p, pathname)) || area.pages[0];
  const areaCount = (a) => a.pages.reduce((n, p) => n + (p.badge ? badges[p.badge] || 0 : 0), 0);
  const strip = 'flex w-full flex-col items-center gap-1 rounded-[10px] px-1 py-2 text-[11px] leading-none no-underline transition-colors';

  return (
    <div className="flex min-h-screen bg-[#f6f6f6] font-sans text-[#171717]">
      <aside className="sticky top-0 hidden h-screen w-[76px] shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-[#e5e5e5] px-2 py-3 text-[#5f5f5f] md:flex">
        <Link to="/admin" aria-label="Everything Valuable admin, overview" className="mb-2 flex h-10 w-10 items-center justify-center"><img src="/icon-192.png" alt="" className="h-8 w-8" /></Link>
        <nav aria-label="Admin areas" className="flex w-full flex-col gap-0.5">
          {AREAS.map((a) => {
            const on = a.key === area.key;
            return (
              <Link key={a.key} to={a.pages[0].path} title={a.full || a.label} aria-current={on ? 'true' : undefined}
                className={`${strip} ${on ? 'bg-white font-semibold text-[#171717] shadow-[0_0_0_1px_#e5e5e5]' : 'font-medium hover:bg-[#ececec] hover:text-[#171717]'}`}>
                <span className="relative"><a.icon className="h-[18px] w-[18px]" strokeWidth={on ? 2.2 : 1.8} aria-hidden="true" /><Count n={areaCount(a)} className="absolute -right-2.5 -top-1.5" /></span>
                <span>{a.label}</span>
              </Link>
            );
          })}
        </nav>
        <Link to="/" title="Back to the site" className={`${strip} mt-auto font-medium hover:bg-[#ececec] hover:text-[#171717]`}><ArrowLeft className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" /><span>Site</span></Link>
      </aside>

      <aside className="sticky top-0 hidden h-screen w-[220px] shrink-0 flex-col overflow-y-auto border-r border-[#e5e5e5] lg:flex">
        <p className="m-0 px-4 pb-1 pt-4 text-xs font-medium text-[#8a8a8a]">Admin</p>
        <h2 className="m-0 px-4 pb-3 text-sm font-semibold">{area.full || area.label}</h2>
        <nav aria-label={area.full || area.label} className="flex flex-col gap-0.5 px-2">
          {area.pages.map((p) => {
            const on = p.path === page.path;
            return (
              <Link key={p.path} to={p.path} aria-current={on ? 'page' : undefined}
                className={`flex h-9 items-center justify-between rounded-[10px] px-2.5 text-[13px] no-underline ${on ? 'bg-white font-semibold text-[#171717] shadow-[0_0_0_1px_#e5e5e5]' : 'font-medium text-[#404040] hover:bg-[#ececec]'}`}>
                <span>{p.label}</span><Count n={p.badge ? badges[p.badge] : 0} />
              </Link>
            );
          })}
        </nav>
        <p className="mt-auto truncate px-4 py-3 text-xs text-[#8a8a8a]" title={me.email}>{me.email}</p>
      </aside>

      <div className="min-w-0 flex-1">
        <nav aria-label="You are here" className="sticky top-0 z-30 flex h-11 items-center gap-2 border-b border-[#e5e5e5] bg-[#f6f6f6]/95 px-4 text-[13px] backdrop-blur md:px-8">
          <Link to="/admin" className="shrink-0 font-medium text-[#5f5f5f] no-underline hover:text-[#171717]">Admin</Link>
          <span className="text-[#b5b5b5]" aria-hidden="true">/</span>
          <Link to={area.pages[0].path} className="hidden shrink-0 font-medium text-[#5f5f5f] no-underline hover:text-[#171717] sm:inline">{area.full || area.label}</Link>
          <span className="hidden text-[#b5b5b5] sm:inline" aria-hidden="true">/</span>
          <span className="truncate font-semibold" aria-current="page">{page.label}</span>
          {/* Narrow screens have no side panels: one menu reaches every page */}
          <select aria-label="Go to an admin page" value={page.path} onChange={(e) => navigate(e.target.value)}
            className="ml-auto h-8 max-w-[45%] rounded-lg border border-[#e5e5e5] bg-white px-2 text-[13px] lg:hidden">
            {AREAS.map((a) => <optgroup key={a.key} label={a.full || a.label}>{a.pages.map((p) => <option key={p.path} value={p.path}>{p.label}</option>)}</optgroup>)}
          </select>
        </nav>
        <main className="mx-auto w-full max-w-[1400px] px-4 pb-14 pt-6 md:px-8 md:pt-7">
          <header className="mb-6">
            <h1 className="m-0 font-serif text-[30px] font-medium leading-tight tracking-[-0.01em]">{pageTitle}</h1>
            {pageSubtitle && <p className="m-0 mt-1.5 text-sm text-[#525252]">{pageSubtitle}</p>}
          </header>
          {children}
        </main>
      </div>
    </div>
  );
}
