import { useLiveQuery } from "dexie-react-hooks";
import { laundryDb } from "../../../db/database";
import type { Category, Item, Service, ServiceConsumable } from "../../../db/types";
import { sortItemsByName, sortServicesByName } from "../services/catalogStats";
import type { SelectOption } from "../types";

export function useServices(): Service[] | undefined {
  return useLiveQuery(async () => {
    const services = await laundryDb.services.toArray();
    return sortServicesByName(services.filter((service) => service.deletedAt === null));
  }, []);
}

export function useActiveServices(): Service[] | undefined {
  return useLiveQuery(async () => {
    const services = await laundryDb.services.toArray();
    return sortServicesByName(
      services.filter((service) => service.deletedAt === null && service.isActive),
    );
  }, []);
}

export function useItems(): Item[] | undefined {
  return useLiveQuery(async () => {
    const items = await laundryDb.items.toArray();
    return sortItemsByName(items.filter((item) => item.deletedAt === null));
  }, []);
}

export function useActiveItems(): Item[] | undefined {
  return useLiveQuery(async () => {
    const items = await laundryDb.items.toArray();
    return sortItemsByName(items.filter((item) => item.deletedAt === null && item.isActive));
  }, []);
}

export function useService(id: string | null): Service | undefined {
  return useLiveQuery(async () => {
    if (!id) return undefined;
    const service = await laundryDb.services.get(id);
    return service && service.deletedAt === null ? service : undefined;
  }, [id]);
}

export function useItem(id: string | null): Item | undefined {
  return useLiveQuery(async () => {
    if (!id) return undefined;
    const item = await laundryDb.items.get(id);
    return item && item.deletedAt === null ? item : undefined;
  }, [id]);
}

export function useCategories(): Category[] | undefined {
  return useLiveQuery(async () => {
    const rows = await laundryDb.categories.toArray();
    return rows
      .filter((category) => category.deletedAt === null)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }, []);
}

export function useSuppliers() {
  return useLiveQuery(async () => {
    const rows = await laundryDb.suppliers.toArray();
    return rows.filter((supplier) => supplier.deletedAt === null);
  }, []);
}

export function useServiceConsumables(): ServiceConsumable[] | undefined {
  return useLiveQuery(async () => laundryDb.serviceConsumables.toArray(), []);
}

export function useServiceOptions(): SelectOption[] | undefined {
  return useLiveQuery(async () => {
    const services = sortServicesByName(
      (await laundryDb.services.toArray()).filter(
        (service) => service.deletedAt === null && service.isActive,
      ),
    );
    return services.map((service) => ({
      value: service.id,
      label: service.sku ? `${service.sku} — ${service.name}` : service.name,
    }));
  }, []);
}

export function useItemOptions(): SelectOption[] | undefined {
  return useLiveQuery(async () => {
    const items = sortItemsByName(
      (await laundryDb.items.toArray()).filter(
        (item) => item.deletedAt === null && item.isActive,
      ),
    );
    return items.map((item) => ({
      value: item.id,
      label: item.sku ? `${item.sku} — ${item.name}` : item.name,
    }));
  }, []);
}
