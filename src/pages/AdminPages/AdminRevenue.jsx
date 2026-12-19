import AdminShell from '@/components/admin/AdminShell';
import { Revenue } from '@/components/admin/Money';

export default function AdminRevenue() {
  return (
    <AdminShell pageTitle="Revenue" pageSubtitle="What sold on Everything Valuable and what Everything Valuable earned.">
      <Revenue />
    </AdminShell>
  );
}
