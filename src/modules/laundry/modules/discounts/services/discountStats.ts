import type { Discount } from "../../../db/types";
import { formatDate } from "../../../lib/format";
import { isDiscountValid } from "../../../lib/validation";
import type { DiscountFilters } from "../types";

export function sortDiscountsByCode(discounts: Discount[]): Discount[] {
  return [...discounts].sort((a, b) => a.code.localeCompare(b.code));
}

export function filterDiscounts(discounts: Discount[], filters: DiscountFilters): Discount[] {
  const needle = filters.search.trim().toLowerCase();
  return discounts.filter((discount) => {
    if (filters.activeOnly && !discount.isActive) return false;
    if (needle === "") return true;
    return [discount.code, discount.name].some((value) => value.toLowerCase().includes(needle));
  });
}

export function discountValidityLabel(discount: Discount): string {
  return `${formatDate(discount.validFrom)} → ${formatDate(discount.validTo)}`;
}

export function discountUsageLabel(discount: Discount): string {
  if (discount.usageLimit === null) return `${discount.usedCount} used`;
  return `${discount.usedCount} / ${discount.usageLimit} used`;
}

export function isDiscountCurrentlyValid(discount: Discount): boolean {
  return isDiscountValid(discount);
}
