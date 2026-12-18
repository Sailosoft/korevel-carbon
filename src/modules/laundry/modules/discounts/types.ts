import type { DiscountScope, DiscountType } from "../../db/types";

export type DiscountInput = {
  id?: string;
  code: string;
  name: string;
  type: DiscountType;
  amountMinor: number | null;
  percentage: number | null;
  appliesTo: DiscountScope;
  validFrom: string;
  validTo: string;
  usageLimit: number | null;
  isActive: boolean;
  isAutomatic?: boolean;
  stackable?: boolean;
  priority?: number;
  serviceIds: string[];
  itemIds: string[];
};

export type DiscountFilters = {
  search: string;
  activeOnly: boolean;
};

export type DiscountTargets = {
  serviceIds: string[];
  itemIds: string[];
};

export const DISCOUNT_TYPES: readonly DiscountType[] = ["Percentage", "FixedAmount"];

export const DISCOUNT_TYPE_LABEL: Record<DiscountType, string> = {
  Percentage: "Percentage",
  FixedAmount: "Fixed amount",
};

export const DISCOUNT_SCOPES: readonly DiscountScope[] = ["Order", "OrderLine", "Service", "Item"];

export const DISCOUNT_SCOPE_LABEL: Record<DiscountScope, string> = {
  Order: "Whole order",
  OrderLine: "Order line",
  Service: "Selected services",
  Item: "Selected items",
};

export const DISCOUNT_TYPE_OPTIONS = DISCOUNT_TYPES.map((type) => ({
  value: type,
  label: DISCOUNT_TYPE_LABEL[type],
}));

export const DISCOUNT_SCOPE_OPTIONS = DISCOUNT_SCOPES.map((scope) => ({
  value: scope,
  label: DISCOUNT_SCOPE_LABEL[scope],
}));
