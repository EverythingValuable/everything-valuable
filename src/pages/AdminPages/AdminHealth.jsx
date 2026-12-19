import AdminShell from '@/components/admin/AdminShell';
import { Health } from '@/components/admin/Ops';

export default function AdminHealth() {
  return (
    <AdminShell pageTitle="Marketplace Health" pageSubtitle="Whether the site is running properly, and how the market is moving.">
      <Health />
    </AdminShell>
  );
}
