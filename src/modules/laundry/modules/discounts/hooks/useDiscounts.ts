import { useLiveQuery } from "dexie-react-hooks";
import { laundryDb } from "../../../db/database";
import type { Discount } from "../../../db/types";
import { isDiscountValid } from "../../../lib/validation";
import { sortDiscountsByCode } from "../services/discountStats";
import type { DiscountTargets } from "../types";

export function useDiscounts(): Discount[] | undefined {
  return useLiveQuery(async () => {
    const discounts = await laundryDb.discounts.toArray();
    return sortDiscountsByCode(discounts.filter((discount) => discount.deletedAt === null));
  }, []);
}

export function useActiveValidDiscounts(): Discount[] | undefined {
  return useLiveQuery(async () => {
    const discounts = await laundryDb.discounts.toArray();
    return sortDiscountsByCode(
      discounts.filter((discount) => discount.deletedAt === null && isDiscountValid(discount)),
    );
  }, []);
}

export function useDiscountTargetsMap(): Map<string, DiscountTargets> | undefined {
  return useLiveQuery(async () => {
    const [serviceRows, itemRows] = await Promise.all([
      laundryDb.discountServices.toArray(),
      laundryDb.discountItems.toArray(),
    ]);
    const map = new Map<string, DiscountTargets>();
    for (const row of serviceRows) {
      const target = map.get(row.discountId) ?? { serviceIds: [], itemIds: [] };
      target.serviceIds.push(row.serviceId);
      map.set(row.discountId, target);
    }
    for (const row of itemRows) {
      const target = map.get(row.discountId) ?? { serviceIds: [], itemIds: [] };
      target.itemIds.push(row.itemId);
      map.set(row.discountId, target);
    }
    return map;
  }, []);
}

export function useDiscountTargets(discountId: string | null): DiscountTargets | undefined {
  return useLiveQuery(async () => {
    if (!discountId) return { serviceIds: [], itemIds: [] };
    const [serviceRows, itemRows] = await Promise.all([
      laundryDb.discountServices.where("discountId").equals(discountId).toArray(),
      laundryDb.discountItems.where("discountId").equals(discountId).toArray(),
    ]);
    return {
      serviceIds: serviceRows.map((row) => row.serviceId),
      itemIds: itemRows.map((row) => row.itemId),
    };
  }, [discountId]);
}
