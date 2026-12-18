import { laundryDb } from "../../../db/database";
import type { Item, Service, ServiceConsumable } from "../../../db/types";
import { newId, ID_PREFIX } from "../../../lib/ids";
import { CURRENCY } from "../../../lib/money";
import { normalizeSku, requiredText } from "../../../lib/validation";
import { assertPermission } from "../../auth/services/actor";
import type { ConsumableInput, ServiceInput } from "../types";

async function findServiceSkuOwner(skuKey: string, excludeId?: string): Promise<Service | undefined> {
  const match = await laundryDb.services.where("skuKey").equals(skuKey).first();
  return match && match.id !== excludeId ? match : undefined;
}

function normalizeConsumables(input: ConsumableInput[]): ConsumableInput[] {
  const seen = new Set<string>();
  const result: ConsumableInput[] = [];
  for (const consumable of input) {
    if (!consumable.itemId) {
      throw new Error("Choose an item for every recipe row.");
    }
    if (seen.has(consumable.itemId)) {
      throw new Error("Each item can appear only once in a recipe.");
    }
    if (!Number.isFinite(consumable.quantity) || consumable.quantity <= 0) {
      throw new Error("Recipe quantities must be greater than zero.");
    }
    seen.add(consumable.itemId);
    result.push({ itemId: consumable.itemId, quantity: consumable.quantity });
  }
  return result;
}

export async function saveService(input: ServiceInput): Promise<Service> {
  await assertPermission("catalog.manage");
  const name = requiredText(input.name, "Service name");
  const description = input.description.trim();
  const sku = input.sku.trim();
  const skuKey = normalizeSku(input.sku);

  if (input.valueMinor < 0) {
    throw new Error("Service price must be zero or greater.");
  }
  if (input.costMinor !== undefined && (!Number.isFinite(input.costMinor) || input.costMinor < 0)) {
    throw new Error("Service cost must be zero or greater.");
  }
  if (
    input.estimatedMinutes !== null &&
    (!Number.isFinite(input.estimatedMinutes) || input.estimatedMinutes < 0)
  ) {
    throw new Error("Estimated minutes must be zero or greater.");
  }

  const consumables = normalizeConsumables(input.consumables);

  return laundryDb.transaction(
    "rw",
    laundryDb.services,
    laundryDb.serviceConsumables,
    laundryDb.items,
    async () => {
      if (skuKey) {
        const owner = await findServiceSkuOwner(skuKey, input.id);
        if (owner) {
          throw new Error(`SKU ${skuKey} is already used by ${owner.name}.`);
        }
      }

      let existingConsumableIds = new Set<string>();
      if (input.id) {
        existingConsumableIds = new Set(
          (
            await laundryDb.serviceConsumables.where("serviceId").equals(input.id).toArray()
          ).map((row) => row.itemId),
        );
      }

      const items = new Map<string, Item>();
      for (const consumable of consumables) {
        const item = await laundryDb.items.get(consumable.itemId);
        if (!item || item.deletedAt !== null) {
          throw new Error("Choose a valid item for every recipe row.");
        }
        if (!item.isActive && !existingConsumableIds.has(item.id)) {
          throw new Error(`Only active items can be added to a recipe (${item.name} is archived).`);
        }
        items.set(item.id, item);
      }

      const now = new Date().toISOString();
      let service: Service;

      if (input.id) {
        const existing = await laundryDb.services.get(input.id);
        if (!existing || existing.deletedAt !== null) {
          throw new Error("This service no longer exists.");
        }
        service = {
          ...existing,
          name,
          description,
          value: Math.round(input.valueMinor),
          currency: CURRENCY,
          categoryId: input.categoryId ?? null,
          cost: Math.round(input.costMinor ?? 0),
          estimatedMinutes: input.estimatedMinutes,
          isActive: input.isActive,
          updatedAt: now,
        };
        if (skuKey) {
          service.sku = sku;
          service.skuKey = skuKey;
        } else {
          delete service.sku;
          delete service.skuKey;
        }
        await laundryDb.services.put(service);
        await laundryDb.serviceConsumables.where("serviceId").equals(service.id).delete();
      } else {
        service = {
          id: newId(ID_PREFIX.service),
          name,
          description,
          value: Math.round(input.valueMinor),
          currency: CURRENCY,
          categoryId: input.categoryId ?? null,
          cost: Math.round(input.costMinor ?? 0),
          estimatedMinutes: input.estimatedMinutes,
          isActive: input.isActive,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        };
        if (skuKey) {
          service.sku = sku;
          service.skuKey = skuKey;
        }
        await laundryDb.services.add(service);
      }

      if (consumables.length > 0) {
        const rows: ServiceConsumable[] = consumables.map((consumable) => ({
          id: newId(ID_PREFIX.consumable),
          serviceId: service.id,
          itemId: consumable.itemId,
          quantity: consumable.quantity,
          createdAt: now,
          updatedAt: now,
        }));
        await laundryDb.serviceConsumables.bulkPut(rows);
      }

      return service;
    },
  );
}

export async function setServiceActive(id: string, isActive: boolean): Promise<void> {
  await assertPermission("catalog.manage");
  await laundryDb.transaction("rw", laundryDb.services, async () => {
    const service = await laundryDb.services.get(id);
    if (!service || service.deletedAt !== null) {
      throw new Error("This service no longer exists.");
    }
    await laundryDb.services.put({ ...service, isActive, updatedAt: new Date().toISOString() });
  });
}

export async function archiveService(id: string): Promise<Service> {
  await assertPermission("catalog.manage");
  return laundryDb.transaction("rw", laundryDb.services, async () => {
    const service = await laundryDb.services.get(id);
    if (!service || service.deletedAt !== null) {
      throw new Error("This service no longer exists.");
    }
    const now = new Date().toISOString();
    const archived: Service = {
      ...service,
      isActive: false,
      deletedAt: now,
      updatedAt: now,
    };
    delete archived.skuKey;
    await laundryDb.services.put(archived);
    return archived;
  });
}
