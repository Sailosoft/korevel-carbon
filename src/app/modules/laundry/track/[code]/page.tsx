import { TrackPage } from "@/modules/laundry/modules/garments/components/TrackPage";

export default async function LaundryTrackPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <TrackPage code={code} />;
}
