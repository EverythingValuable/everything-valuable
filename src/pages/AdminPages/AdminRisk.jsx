import AdminShell from '@/components/admin/AdminShell';
import { RiskFlags } from '@/components/admin/Ops';

export default function AdminRisk() {
  return (
    <AdminShell pageTitle="Risk Flags" pageSubtitle="Problems that need a person to look at them.">
      <RiskFlags />
    </AdminShell>
  );
}
