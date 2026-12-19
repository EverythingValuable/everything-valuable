import AdminShell from '@/components/admin/AdminShell';
import { Overview } from '@/components/admin/Ops';

export default function AdminDashboardNew() {
  return (
    <AdminShell pageTitle="Overview" pageSubtitle="What needs you today, and how the marketplace is doing. Test accounts are left out.">
      <Overview />
    </AdminShell>
  );
}
