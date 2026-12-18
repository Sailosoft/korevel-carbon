import { laundryDb } from "../../../db/database";
import type { OrderEventType } from "../../../db/types";
import { ID_PREFIX, newId } from "../../../lib/ids";
import { resolveActor } from "../../auth/services/actor";

export type OrderEventExtra = {
  orderLineId?: string | null;
  metadata?: Record<string, unknown> | null;
};

/**
 * Best-effort order timeline entry. A failure to write history must never
 * roll back the business operation that already succeeded.
 */
export async function recordOrderEvent(
  orderId: string,
  type: OrderEventType,
  message: string,
  extra: OrderEventExtra = {},
): Promise<void> {
  try {
    const actor = await resolveActor();
    await laundryDb.orderEvents.add({
      id: newId(ID_PREFIX.orderEvent),
      orderId,
      orderLineId: extra.orderLineId ?? null,
      type,
      message,
      actorId: actor.id,
      actorName: actor.name,
      metadata: extra.metadata ? JSON.stringify(extra.metadata) : null,
      createdAt: new Date().toISOString(),
    });
  } catch (cause) {
    console.warn("Failed to record order event", cause);
  }
}
