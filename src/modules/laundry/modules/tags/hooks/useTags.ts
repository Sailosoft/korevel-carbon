import { useLiveQuery } from "dexie-react-hooks";
import { laundryDb } from "../../../db/database";
import type { OrderTag, Tag } from "../../../db/types";

function sortTags(tags: Tag[]): Tag[] {
  return [...tags].sort((a, b) => a.name.localeCompare(b.name));
}

export function useTags(): Tag[] | undefined {
  return useLiveQuery(async () => {
    const tags = await laundryDb.tags.toArray();
    return sortTags(tags.filter((tag) => tag.deletedAt === null));
  }, []);
}

export function useAllTags(): Tag[] | undefined {
  return useLiveQuery(async () => {
    const tags = await laundryDb.tags.toArray();
    return sortTags(tags);
  }, []);
}

export function useAllOrderTags(): OrderTag[] | undefined {
  return useLiveQuery(async () => laundryDb.orderTags.toArray(), []);
}

export function useOrderTags(orderId: string | null): Tag[] | undefined {
  return useLiveQuery(async () => {
    if (!orderId) return [];
    const links = await laundryDb.orderTags.where("orderId").equals(orderId).toArray();
    if (links.length === 0) return [];
    const tags = await laundryDb.tags.bulkGet(links.map((link) => link.tagId));
    return sortTags(tags.filter((tag): tag is Tag => tag !== undefined));
  }, [orderId]);
}
