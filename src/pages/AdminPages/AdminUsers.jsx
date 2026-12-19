import AdminShell from '@/components/admin/AdminShell';
import People from '@/components/admin/People';

export default function AdminUsers() {
  return (
    <AdminShell pageTitle="Users" pageSubtitle="Everyone with an account. Click a person to see what they've done and manage their account.">
      <People />
    </AdminShell>
  );
}
