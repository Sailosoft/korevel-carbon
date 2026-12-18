import { DiscountsPage } from "@/modules/laundry";
import { RequirePermission } from "@/modules/laundry/shared/components/RequirePermission";

export default function LaundryDiscountsPage() {
  return (
    <RequirePermission permission="discounts.view">
      <DiscountsPage />
    </RequirePermission>
  );
}
