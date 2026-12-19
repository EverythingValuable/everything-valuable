import AdminShell from '@/components/admin/AdminShell';
import { Fees } from '@/components/admin/Money';

export default function AdminFees() {
  return (
    <AdminShell pageTitle="Fees" pageSubtitle="The service fee charged to each winning buyer.">
      <Fees />
    </AdminShell>
  );
}
