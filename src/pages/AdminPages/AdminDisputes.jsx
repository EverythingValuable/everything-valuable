import AdminShell from '@/components/admin/AdminShell';
import TicketDesk from '@/components/admin/TicketDesk';

export default function AdminDisputes() {
  return (
    <AdminShell pageTitle="Disputes" pageSubtitle="Support messages filed as a dispute between a buyer and a seller.">
      <TicketDesk disputes />
    </AdminShell>
  );
}
