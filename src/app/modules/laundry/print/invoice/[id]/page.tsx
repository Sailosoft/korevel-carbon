import { OrderPrintPage } from "@/modules/laundry/modules/printing/components/PrintPages";

export default async function PrintInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OrderPrintPage orderId={id} variant="invoice" />;
}
