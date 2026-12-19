import AdminShell from '@/components/admin/AdminShell';
import { ActivityLog } from '@/components/admin/Ops';

export default function AdminActivity() {
  return (
    <AdminShell pageTitle="Activity Log" pageSubtitle="Everything that happened on the site, newest first.">
      <ActivityLog />
    </AdminShell>
  );
}
