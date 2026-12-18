import { ZReportPrintPage } from "@/modules/laundry/modules/printing/components/PrintPages";

export default async function PrintZReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ZReportPrintPage sessionId={id} />;
}
