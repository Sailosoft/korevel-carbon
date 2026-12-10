import { laundryDb } from "../../../db/database";
import type { OrderTag, Tag } from "../../../db/types";
import { ID_PREFIX, newId } from "../../../lib/ids";
import { recordOrderEvent } from "../../orders/services/orderEventService";
import { TAG_COLORS, type TagInput } from "../types";

function normalizeName(name: string): string {
  return name.trim();
}

function nameKeyOf(name: string): string {
  return normalizeName(name).toLowerCase();
}

function assertName(name: string): string {
  const clean = normalizeName(name);
  if (clean === "") throw new Error("Enter a tag name.");
  return clean;
}

function assertColor(color: string): void {
  if (!TAG_COLORS.includes(color as (typeof TAG_COLORS)[number])) {
    throw new Error("Choose a valid tag color.");
  }
}

async function assertUniqueName(nameKey: string, exceptId?: string): Promise<void> {
  const matches = await laundryDb.tags.where("nameKey").equals(nameKey).toArray();
  const duplicate = matches.find((tag) => tag.id !== exceptId && tag.deletedAt === null);
  if (duplicate) {
    throw new Error(`A tag named "${duplicate.name}" already exists.`);
  }
}

export async function createTag(input: TagInput): Promise<Tag> {
  const name = assertName(input.name);
  const nameKey = nameKeyOf(name);
  assertColor(input.color);

  return laundryDb.transaction("rw", laundryDb.tags, async () => {
    await assertUniqueName(nameKey);
    const now = new Date().toISOString();
    const tag: Tag = {
      id: newId(ID_PREFIX.tag),
      name,
      nameKey,
      color: input.color,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await laundryDb.tags.add(tag);
    return tag;
  });
}

export async function updateTag(tagId: string, input: TagInput): Promise<Tag> {
  const name = assertName(input.name);
  const nameKey = nameKeyOf(name);
  assertColor(input.color);

  return laundryDb.transaction("rw", laundryDb.tags, async () => {
    const tag = await laundryDb.tags.get(tagId);
    if (!tag || tag.deletedAt !== null) {
      throw new Error("This tag no longer exists.");
    }
    await assertUniqueName(nameKey, tag.id);
    const updated: Tag = {
      ...tag,
      name,
      nameKey,
      color: input.color,
      updatedAt: new Date().toISOString(),
    };
    await laundryDb.tags.put(updated);
    return updated;
  });
}

export async function archiveTag(tagId: string): Promise<void> {
  await laundryDb.transaction("rw", laundryDb.tags, async () => {
    const tag = await laundryDb.tags.get(tagId);
    if (!tag || tag.deletedAt !== null) {
      throw new Error("This tag no longer exists.");
    }
    const now = new Date().toISOString();
    await laundryDb.tags.put({ ...tag, deletedAt: now, updatedAt: now });
  });
}

export async function setOrderTags(orderId: string, tagIds: string[]): Promise<void> {
  const uniqueTagIds = Array.from(new Set(tagIds));

  await laundryDb.transaction(
    "rw",
    [laundryDb.orders, laundryDb.tags, laundryDb.orderTags],
    async () => {
      const order = await laundryDb.orders.get(orderId);
      if (!order || order.deletedAt !== null) {
        throw new Error("This order no longer exists.");
      }

      const existing: OrderTag[] = await laundryDb.orderTags
        .where("orderId")
        .equals(orderId)
        .toArray();
      const existingIds = new Set(existing.map((link) => link.tagId));

      const tags = await laundryDb.tags.bulkGet(uniqueTagIds);
      for (const tag of tags) {
        if (!tag) {
          throw new Error("One of the selected tags is no longer available.");
        }
        if (tag.deletedAt !== null && !existingIds.has(tag.id)) {
          throw new Error("One of the selected tags is no longer available.");
        }
      }

      const removed = existing.filter((link) => !uniqueTagIds.includes(link.tagId));
      if (removed.length > 0) {
        await laundryDb.orderTags.bulkDelete(removed.map((link) => link.id));
      }

      const now = new Date().toISOString();
      const added = uniqueTagIds
        .filter((tagId) => !existingIds.has(tagId))
        .map((tagId) => ({
          id: newId(ID_PREFIX.orderTag),
          orderId,
          tagId,
          createdAt: now,
        }));
      if (added.length > 0) {
        await laundryDb.orderTags.bulkPut(added);
      }
    },
  );

  await recordOrderEvent(orderId, "TagsChanged", "Order tags updated.");
}

export async function attachTag(orderId: string, tagId: string): Promise<void> {
  const existing = await laundryDb.orderTags
    .where("[orderId+tagId]")
    .equals([orderId, tagId])
    .first();
  if (existing) return;
  const tags = await laundryDb.orderTags.where("orderId").equals(orderId).toArray();
  await setOrderTags(
    orderId,
    [...tags.map((link) => link.tagId), tagId],
  );
}

export async function detachTag(orderId: string, tagId: string): Promise<void> {
  const tags = await laundryDb.orderTags.where("orderId").equals(orderId).toArray();
  await setOrderTags(
    orderId,
    tags.map((link) => link.tagId).filter((id) => id !== tagId),
  );
}
