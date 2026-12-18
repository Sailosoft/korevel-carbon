import type { ItemUnit, ServiceConsumable } from "../../db/types";

export type CatalogTab = "services" | "items" | "categories";

export type ConsumableInput = {
  itemId: string;
  quantity: number;
};

export type ServiceInput = {
  id?: string;
  sku: string;
  name: string;
  description: string;
  valueMinor: number;
  costMinor?: number;
  categoryId?: string | null;
  estimatedMinutes: number | null;
  isActive: boolean;
  consumables: ConsumableInput[];
};

export type ItemInput = {
  id?: string;
  sku: string;
  name: string;
  description: string;
  unit: ItemUnit;
  valueMinor: number;
  costMinor?: number;
  categoryId?: string | null;
  defaultSupplierId?: string | null;
  initialStock: number;
  reorderLevel: number | null;
  isActive: boolean;
};

export type CatalogFilters = {
  search: string;
  activeOnly: boolean;
};

export type ServiceWithConsumables = {
  consumables: ServiceConsumable[];
};

export const ITEM_UNITS: readonly ItemUnit[] = ["ml", "l", "g", "kg", "pcs"];

export const ITEM_UNIT_LABEL: Record<ItemUnit, string> = {
  ml: "ml",
  l: "L",
  g: "g",
  kg: "kg",
  pcs: "pcs",
};

export const ITEM_UNIT_OPTIONS = ITEM_UNITS.map((unit) => ({
  value: unit,
  label: ITEM_UNIT_LABEL[unit],
}));

export type SelectOption = {
  value: string;
  label: string;
};
