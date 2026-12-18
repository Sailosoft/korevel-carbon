import { laundryDb } from "../../../db/database";
import type { Item, StockMovement } from "../../../db/types";
import { newId, ID_PREFIX } from "../../../lib/ids";
import { CURRENCY } from "../../../lib/money";
import { normalizeSku, requiredText } from "../../../lib/validation";
import { assertPermission } from "../../auth/services/actor";
import type { ItemInput } from "../types";

async function findItemSkuOwner(skuKey: string, excludeId?: string): Promise<Item | undefined> {
  const match = await laundryDb.items.where("skuKey").equals(skuKey).first();
  return match && match.id !== excludeId ? match : undefined;
}

export async function saveItem(input: ItemInput): Promise<Item> {
  await assertPermission("catalog.manage");
  const name = requiredText(input.name, "Item name");
  const description = input.description.trim();
  const sku = input.sku.trim();
  const skuKey = normalizeSku(input.sku);

  if (input.valueMinor < 0) {
    throw new Error("Item price must be zero or greater.");
  }
  if (input.costMinor !== undefined && (!Number.isFinite(input.costMinor) || input.costMinor < 0)) {
    throw new Error("Item cost must be zero or greater.");
  }
  if (!Number.isFinite(input.initialStock) || input.initialStock < 0) {
    throw new Error("Initial stock must be zero or greater.");
  }
  if (
    input.reorderLevel !== null &&
    (!Number.isFinite(input.reorderLevel) || input.reorderLevel < 0)
  ) {
    throw new Error("Reorder level must be zero or greater.");
  }

  return laundryDb.transaction(
    "rw",
    laundryDb.items,
    laundryDb.stockMovements,
    async () => {
      if (skuKey) {
        const owner = await findItemSkuOwner(skuKey, input.id);
        if (owner) {
          throw new Error(`SKU ${skuKey} is already used by ${owner.name}.`);
        }
      }

      const now = new Date().toISOString();

      if (input.id) {
        const existing = await laundryDb.items.get(input.id);
        if (!existing || existing.deletedAt !== null) {
          throw new Error("This item no longer exists.");
        }
        const updated: Item = {
          ...existing,
          name,
          description,
          unit: input.unit,
          value: Math.round(input.valueMinor),
          currency: CURRENCY,
          categoryId: input.categoryId ?? null,
          cost: Math.round(input.costMinor ?? 0),
          defaultSupplierId: input.defaultSupplierId ?? null,
          reorderLevel: input.reorderLevel,
          isActive: input.isActive,
          updatedAt: now,
        };
        if (skuKey) {
          updated.sku = sku;
          updated.skuKey = skuKey;
        } else {
          delete updated.sku;
          delete updated.skuKey;
        }
        await laundryDb.items.put(updated);
        return updated;
      }

      const created: Item = {
        id: newId(ID_PREFIX.item),
        name,
        description,
        unit: input.unit,
        value: Math.round(input.valueMinor),
        currency: CURRENCY,
        categoryId: input.categoryId ?? null,
        cost: Math.round(input.costMinor ?? 0),
        defaultSupplierId: input.defaultSupplierId ?? null,
        stockQuantity: input.initialStock,
        reorderLevel: input.reorderLevel,
        isActive: input.isActive,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      if (skuKey) {
        created.sku = sku;
        created.skuKey = skuKey;
      }
      await laundryDb.items.add(created);

      if (input.initialStock > 0) {
        const movement: StockMovement = {
          id: newId(ID_PREFIX.stockMovement),
          itemId: created.id,
          type: "Restock",
          quantity: input.initialStock,
          allowNegativeOverride: false,
          note: "Initial stock",
          createdAt: now,
        };
        await laundryDb.stockMovements.add(movement);
      }

      return created;
    },
  );
}

export async function setItemActive(id: string, isActive: boolean): Promise<void> {
  await assertPermission("catalog.manage");
  await laundryDb.transaction("rw", laundryDb.items, async () => {
    const item = await laundryDb.items.get(id);
    if (!item || item.deletedAt !== null) {
      throw new Error("This item no longer exists.");
    }
    await laundryDb.items.put({ ...item, isActive, updatedAt: new Date().toISOString() });
  });
}

export async function archiveItem(id: string): Promise<Item> {
  await assertPermission("catalog.manage");
  return laundryDb.transaction("rw", laundryDb.items, async () => {
    const item = await laundryDb.items.get(id);
    if (!item || item.deletedAt !== null) {
      throw new Error("This item no longer exists.");
    }
    const now = new Date().toISOString();
    const archived: Item = {
      ...item,
      isActive: false,
      deletedAt: now,
      updatedAt: now,
    };
    delete archived.skuKey;
    await laundryDb.items.put(archived);
    return archived;
  });
}
