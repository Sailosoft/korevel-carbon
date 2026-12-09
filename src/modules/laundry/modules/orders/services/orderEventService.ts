import { laundryDb } from "../../../db/database";
import type { OrderEventType } from "../../../db/types";
import { ID_PREFIX, newId } from "../../../lib/ids";

/**
 * Best-effort order timeline entry. A failure to write history must never
 * roll back the business operation that already succeeded.
 */
export async function recordOrderEvent(
  orderId: string,
  type: OrderEventType,
  message: string,
): Promise<void> {
  try {
    await laundryDb.orderEvents.add({
      id: newId(ID_PREFIX.orderEvent),
      orderId,
      type,
      message,
      createdAt: new Date().toISOString(),
    });
  } catch (cause) {
    console.warn("Failed to record order event", cause);
  }
}
