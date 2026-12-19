import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';

export default function AdminHeader({ pageTitle, pageSubtitle }) {
  const { data: user } = useQuery({ queryKey: ['admin-me'], queryFn: () => base44.auth.me(), staleTime: 300000 });
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-8 py-5">
        <div>
          <h1 className="font-serif text-2xl font-bold text-foreground">{pageTitle}</h1>
          {pageSubtitle && <p className="mt-1 text-sm text-muted-foreground">{pageSubtitle}</p>}
        </div>
        <div className="flex items-center gap-4 text-sm">
          <Link to="/" className="text-muted-foreground underline-offset-2 hover:underline">View the site</Link>
          {user && <span className="text-muted-foreground">{user.email}</span>}
        </div>
      </div>
    </header>
  );
}
