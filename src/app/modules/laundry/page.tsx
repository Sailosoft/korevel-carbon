import { DashboardPage } from "@/modules/laundry";
import { RequirePermission } from "@/modules/laundry/shared/components/RequirePermission";

export default function LaundryDashboardPage() {
  return (
    <RequirePermission permission="dashboard.view">
      <DashboardPage />
    </RequirePermission>
  );
}
