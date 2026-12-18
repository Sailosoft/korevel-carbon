import { PaymentsPage } from "@/modules/laundry";
import { RequirePermission } from "@/modules/laundry/shared/components/RequirePermission";

export default function LaundryPaymentsPage() {
  return (
    <RequirePermission permission="payments.view">
      <PaymentsPage />
    </RequirePermission>
  );
}
