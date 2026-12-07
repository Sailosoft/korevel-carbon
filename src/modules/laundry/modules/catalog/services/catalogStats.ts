import type { Item, Service, ServiceConsumable } from "../../../db/types";
import type { CatalogFilters } from "../types";

export function sortServicesByName(services: Service[]): Service[] {
  return [...services].sort((a, b) => a.name.localeCompare(b.name));
}

export function sortItemsByName(items: Item[]): Item[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name));
}

export function filterServices(services: Service[], filters: CatalogFilters): Service[] {
  const needle = filters.search.trim().toLowerCase();
  return services.filter((service) => {
    if (filters.activeOnly && !service.isActive) return false;
    if (needle === "") return true;
    return [service.name, service.sku ?? "", service.description].some((value) =>
      value.toLowerCase().includes(needle),
    );
  });
}

export function filterItems(items: Item[], filters: CatalogFilters): Item[] {
  const needle = filters.search.trim().toLowerCase();
  return items.filter((item) => {
    if (filters.activeOnly && !item.isActive) return false;
    if (needle === "") return true;
    return [item.name, item.sku ?? "", item.description].some((value) =>
      value.toLowerCase().includes(needle),
    );
  });
}

export function countConsumablesByService(
  consumables: ServiceConsumable[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const consumable of consumables) {
    counts.set(consumable.serviceId, (counts.get(consumable.serviceId) ?? 0) + 1);
  }
  return counts;
}

export function countServiceUsageByItem(
  consumables: ServiceConsumable[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const consumable of consumables) {
    counts.set(consumable.itemId, (counts.get(consumable.itemId) ?? 0) + 1);
  }
  return counts;
}

export function groupConsumablesByService(
  consumables: ServiceConsumable[],
): Map<string, ServiceConsumable[]> {
  const grouped = new Map<string, ServiceConsumable[]>();
  for (const consumable of consumables) {
    const list = grouped.get(consumable.serviceId);
    if (list) {
      list.push(consumable);
    } else {
      grouped.set(consumable.serviceId, [consumable]);
    }
  }
  return grouped;
}

export function isLowStock(item: Item): boolean {
  return item.reorderLevel !== null && item.stockQuantity <= item.reorderLevel;
}
