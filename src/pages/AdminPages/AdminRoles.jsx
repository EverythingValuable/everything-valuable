import AdminShell from '@/components/admin/AdminShell';
import People from '@/components/admin/People';

export default function AdminRoles() {
  return (
    <AdminShell pageTitle="Admin Roles" pageSubtitle="Who can run Everything Valuable.">
      <People admins />
    </AdminShell>
  );
}
