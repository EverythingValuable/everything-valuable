import React, { useState } from 'react';
import AdminSidebar from './AdminSidebar';
import AdminHeader from './AdminHeader';
import { useQuery } from '@tanstack/react-query';
import { Navigate, useLocation } from 'react-router-dom';
import { base44 } from '@/api/base44Client';

export default function AdminShell({ children, pageTitle, pageSubtitle }) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const location = useLocation();
  // Only admins get in. The server guards the data as well; this keeps everyone else out of the screens.
  const { data: me, isLoading } = useQuery({ queryKey: ['admin-me'], queryFn: () => base44.auth.me().catch(() => null), staleTime: 60000 });
  if (isLoading) return <div className="p-10 text-sm text-muted-foreground">Loading…</div>;
  if (!me) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (!['admin', 'super_admin'].includes(me.role)) {
    return (
      <div className="mx-auto max-w-md p-10 text-center">
        <h1 className="text-xl font-semibold">Admins only</h1>
        <p className="mt-2 text-sm text-muted-foreground">You're signed in as {me.email}, which isn't an admin account.</p>
        <a href="/" className="mt-4 inline-block text-sm underline">Back to the site</a>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-amber-50/30">
      {/* Left Sidebar */}
      <AdminSidebar open={sidebarOpen} onToggle={() => setSidebarOpen(!sidebarOpen)} />

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header */}
        <AdminHeader pageTitle={pageTitle} pageSubtitle={pageSubtitle} />

        {/* Content Area */}
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-7xl mx-auto px-8 py-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}