import AdminShell from '@/components/admin/AdminShell';
import { Payouts } from '@/components/admin/Money';

export default function AdminPayouts() {
  return (
    <AdminShell pageTitle="Payouts" pageSubtitle="Where each seller stands with their buyers.">
      <Payouts />
    </AdminShell>
  );
}
