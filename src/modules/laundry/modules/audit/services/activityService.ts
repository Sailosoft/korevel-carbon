import { laundryDb } from "../../../db/database";
import type { ActivityLog } from "../../../db/types";
import { ID_PREFIX, newId } from "../../../lib/ids";
import { resolveActor } from "../../auth/services/actor";

export type ActivityInput = {
  module: string;
  entityType: string;
  entityId?: string | null;
  action: string;
  summary: string;
  metadata?: Record<string, unknown> | null;
  actor?: { id: string | null; name: string };
};

export async function recordActivity(input: ActivityInput): Promise<void> {
  try {
    const actor = input.actor ?? (await resolveActor());
    const entry: ActivityLog = {
      id: newId(ID_PREFIX.activity),
      module: input.module,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      action: input.action,
      summary: input.summary,
      metadata: input.metadata ? JSON.stringify(input.metadata) : null,
      actorId: actor.id,
      actorName: actor.name,
      createdAt: new Date().toISOString(),
    };
    await laundryDb.activityLog.add(entry);
  } catch (cause) {
    console.warn("Failed to record activity", cause);
  }
}
