import { CustomerDetailPage } from "@/modules/laundry";
import { RequirePermission } from "@/modules/laundry/shared/components/RequirePermission";

export default async function LaundryCustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <RequirePermission permission="customers.view">
      <CustomerDetailPage customerId={id} />
    </RequirePermission>
  );
}
