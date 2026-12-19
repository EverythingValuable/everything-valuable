import AdminShell from '@/components/admin/AdminShell';
import Listings from '@/components/admin/Listings';

export default function AdminListings() {
  return (
    <AdminShell pageTitle="Listings" pageSubtitle="Every item on Everything Valuable, by stage.">
      <Listings />
    </AdminShell>
  );
}
