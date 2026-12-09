import { useLiveQuery } from "dexie-react-hooks";
import { laundryDb } from "../../../db/database";
import type { OrderEvent } from "../../../db/types";

export function useOrderEvents(orderId: string | null): OrderEvent[] | undefined {
  return useLiveQuery(async () => {
    if (!orderId) return [];
    const events = await laundryDb.orderEvents
      .where("orderId")
      .equals(orderId)
      .toArray();
    return events.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [orderId]);
}

export function useAllOrderEvents(): OrderEvent[] | undefined {
  return useLiveQuery(async () => laundryDb.orderEvents.toArray(), []);
}
