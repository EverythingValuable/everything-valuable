import AdminShell from '@/components/admin/AdminShell';
import TicketDesk from '@/components/admin/TicketDesk';

export default function AdminSupport() {
  return (
    <AdminShell pageTitle="Support Tickets" pageSubtitle="Messages from buyers and sellers. Replies go out by email from Everything Valuable.">
      <TicketDesk />
    </AdminShell>
  );
}
