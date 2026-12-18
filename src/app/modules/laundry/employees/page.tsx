import { EmployeesPage } from "@/modules/laundry";
import { RequirePermission } from "@/modules/laundry/shared/components/RequirePermission";

export default function LaundryEmployeesPage() {
  return (
    <RequirePermission permission="employees.view">
      <EmployeesPage />
    </RequirePermission>
  );
}
