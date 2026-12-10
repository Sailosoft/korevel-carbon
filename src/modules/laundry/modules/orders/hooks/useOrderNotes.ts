import { useLiveQuery } from "dexie-react-hooks";
import { laundryDb } from "../../../db/database";
import type { OrderNote } from "../../../db/types";

export function useOrderNotes(orderId: string | null): OrderNote[] | undefined {
  return useLiveQuery(async () => {
    if (!orderId) return [];
    const notes = await laundryDb.orderNotes.where("orderId").equals(orderId).toArray();
    return notes.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [orderId]);
}
