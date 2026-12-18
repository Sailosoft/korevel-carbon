import { Suspense } from "react";
import { FulfillmentPage } from "@/modules/laundry";
import { RequirePermission } from "@/modules/laundry/shared/components/RequirePermission";

export default function LaundryFulfillmentPage() {
  return (
    <RequirePermission permission="fulfillment.view">
      <Suspense fallback={null}>
        <FulfillmentPage />
      </Suspense>
    </RequirePermission>
  );
}
