import { OrderDetailPage } from "@/modules/laundry";

export default async function LaundryOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <OrderDetailPage orderId={id} />;
}
