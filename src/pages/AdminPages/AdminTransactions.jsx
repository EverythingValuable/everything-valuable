import AdminShell from '@/components/admin/AdminShell';
import { Transactions } from '@/components/admin/Money';

export default function AdminTransactions() {
  return (
    <AdminShell pageTitle="Transactions" pageSubtitle="Every sale, how it sold, and where its fee and invoice stand.">
      <Transactions />
    </AdminShell>
  );
}
