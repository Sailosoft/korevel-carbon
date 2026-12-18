import { OrderDetailPage } from "@/modules/laundry";
import { RequirePermission } from "@/modules/laundry/shared/components/RequirePermission";

export default async function LaundryOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <RequirePermission permission="orders.view">
      <OrderDetailPage orderId={id} />
    </RequirePermission>
  );
}
