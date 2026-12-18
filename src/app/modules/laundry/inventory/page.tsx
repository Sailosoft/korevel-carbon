import { InventoryPage } from "@/modules/laundry";
import { RequirePermission } from "@/modules/laundry/shared/components/RequirePermission";

export default function LaundryInventoryPage() {
  return (
    <RequirePermission permission="inventory.view">
      <InventoryPage />
    </RequirePermission>
  );
}
