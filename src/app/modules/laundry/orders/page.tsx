import { OrdersPage } from "@/modules/laundry";
import { RequirePermission } from "@/modules/laundry/shared/components/RequirePermission";

export default function LaundryOrdersPage() {
  return (
    <RequirePermission permission="orders.view">
      <OrdersPage />
    </RequirePermission>
  );
}
