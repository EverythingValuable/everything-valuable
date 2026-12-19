import AdminShell from '@/components/admin/AdminShell';
import { Invoices } from '@/components/admin/Money';

export default function AdminInvoices() {
  return (
    <AdminShell pageTitle="Invoices" pageSubtitle="Every invoice sellers have sent their buyers.">
      <Invoices />
    </AdminShell>
  );
}
