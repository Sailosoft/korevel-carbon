import { Suspense } from "react";
import { FulfillmentPage } from "@/modules/laundry";

export default function LaundryFulfillmentPage() {
  return (
    <Suspense fallback={null}>
      <FulfillmentPage />
    </Suspense>
  );
}
