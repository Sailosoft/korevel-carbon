import { laundryDb } from "../../../db/database";
import type { Discount, DiscountItem, DiscountService } from "../../../db/types";
import { newId, ID_PREFIX } from "../../../lib/ids";
import { normalizeCode, requiredText } from "../../../lib/validation";
import { assertPermission } from "../../auth/services/actor";
import type { DiscountInput } from "../types";

async function findCodeOwner(codeKey: string, excludeId?: string): Promise<Discount | undefined> {
  const match = await laundryDb.discounts.where("codeKey").equals(codeKey).first();
  return match && match.id !== excludeId ? match : undefined;
}

function uniqueIds(values: string[]): string[] {
  return Array.from(new Set(values.filter((value) => value !== "")));
}

export async function saveDiscount(input: DiscountInput): Promise<Discount> {
  const code = requiredText(input.code, "Discount code");
  const codeKey = normalizeCode(code);
  const name = requiredText(input.name, "Discount name");

  if (input.validFrom.trim() === "" || input.validTo.trim() === "") {
    throw new Error("Select a validity window.");
  }

  let amount: number | null = null;
  let percentage: number | null = null;
  if (input.type === "Percentage") {
    if (input.percentage === null || !Number.isFinite(input.percentage)) {
      throw new Error("Enter a percentage between 0 and 100.");
    }
    if (input.percentage < 0 || input.percentage > 100) {
      throw new Error("Percentage must be between 0 and 100.");
    }
    percentage = input.percentage;
  } else {
    if (input.amountMinor === null || !Number.isFinite(input.amountMinor)) {
      throw new Error("Enter a fixed discount amount.");
    }
    if (input.amountMinor <= 0) {
      throw new Error("Fixed discount amount must be greater than zero.");
    }
    amount = Math.round(input.amountMinor);
  }

  if (
    input.usageLimit !== null &&
    (!Number.isInteger(input.usageLimit) || input.usageLimit <= 0)
  ) {
    throw new Error("Usage limit must be a positive whole number.");
  }

  const serviceIds = uniqueIds(input.serviceIds);
  const itemIds = uniqueIds(input.itemIds);

  if (input.appliesTo === "Service" && serviceIds.length === 0) {
    throw new Error("Choose at least one service for this discount scope.");
  }
  if (input.appliesTo === "Item" && itemIds.length === 0) {
    throw new Error("Choose at least one item for this discount scope.");
  }

  return laundryDb.transaction(
    "rw",
    laundryDb.discounts,
    laundryDb.discountServices,
    laundryDb.discountItems,
    async () => {
      const owner = await findCodeOwner(codeKey, input.id);
      if (owner) {
        throw new Error(`Discount code ${codeKey} is already in use.`);
      }

      for (const serviceId of serviceIds) {
        const service = await laundryDb.services.get(serviceId);
        if (!service || service.deletedAt !== null) {
          throw new Error("Choose valid services for this discount.");
        }
      }
      for (const itemId of itemIds) {
        const item = await laundryDb.items.get(itemId);
        if (!item || item.deletedAt !== null) {
          throw new Error("Choose valid items for this discount.");
        }
      }

      const now = new Date().toISOString();
      let discount: Discount;

      if (input.id) {
        const existing = await laundryDb.discounts.get(input.id);
        if (!existing || existing.deletedAt !== null) {
          throw new Error("This discount no longer exists.");
        }
        discount = {
          ...existing,
          code: codeKey,
          codeKey,
          name,
          type: input.type,
          amount,
          percentage,
          appliesTo: input.appliesTo,
          validFrom: input.validFrom,
          validTo: input.validTo,
          usageLimit: input.usageLimit,
          isActive: input.isActive,
          isAutomatic: input.isAutomatic ?? existing.isAutomatic ?? false,
          stackable: input.stackable ?? existing.stackable ?? true,
          priority: input.priority ?? existing.priority ?? 100,
          updatedAt: now,
        };
        await laundryDb.discounts.put(discount);
        await laundryDb.discountServices.where("discountId").equals(discount.id).delete();
        await laundryDb.discountItems.where("discountId").equals(discount.id).delete();
      } else {
        discount = {
          id: newId(ID_PREFIX.discount),
          code: codeKey,
          codeKey,
          name,
          type: input.type,
          amount,
          percentage,
          appliesTo: input.appliesTo,
          validFrom: input.validFrom,
          validTo: input.validTo,
          usageLimit: input.usageLimit,
          usedCount: 0,
          isActive: input.isActive,
          isAutomatic: input.isAutomatic ?? false,
          stackable: input.stackable ?? true,
          priority: input.priority ?? 100,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        };
        await laundryDb.discounts.add(discount);
      }

      if (input.appliesTo === "Service" && serviceIds.length > 0) {
        const rows: DiscountService[] = serviceIds.map((serviceId) => ({
          id: newId(ID_PREFIX.discountService),
          discountId: discount.id,
          serviceId,
        }));
        await laundryDb.discountServices.bulkPut(rows);
      }
      if (input.appliesTo === "Item" && itemIds.length > 0) {
        const rows: DiscountItem[] = itemIds.map((itemId) => ({
          id: newId(ID_PREFIX.discountItem),
          discountId: discount.id,
          itemId,
        }));
        await laundryDb.discountItems.bulkPut(rows);
      }

      return discount;
    },
  );
}

export async function setDiscountActive(id: string, isActive: boolean): Promise<void> {
  await assertPermission("discounts.manage");
  await laundryDb.transaction("rw", laundryDb.discounts, async () => {
    const discount = await laundryDb.discounts.get(id);
    if (!discount || discount.deletedAt !== null) {
      throw new Error("This discount no longer exists.");
    }
    await laundryDb.discounts.put({ ...discount, isActive, updatedAt: new Date().toISOString() });
  });
}

export async function archiveDiscount(id: string): Promise<Discount> {
  await assertPermission("discounts.manage");
  return laundryDb.transaction("rw", laundryDb.discounts, async () => {
    const discount = await laundryDb.discounts.get(id);
    if (!discount || discount.deletedAt !== null) {
      throw new Error("This discount no longer exists.");
    }
    const now = new Date().toISOString();
    const archived: Discount = {
      ...discount,
      isActive: false,
      deletedAt: now,
      updatedAt: now,
    };
    delete archived.codeKey;
    await laundryDb.discounts.put(archived);
    return archived;
  });
}
