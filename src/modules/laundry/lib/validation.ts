import type { Discount } from "../db/types";
import { CURRENCY } from "./money";

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export function requiredText(value: string, label: string): string {
  const trimmed = value.trim();
  if (trimmed === "") {
    throw new Error(`${label} is required.`);
  }
  return trimmed;
}

export function optionalText(value: string): string {
  return value.trim();
}

export function normalizeSku(value: string): string | undefined {
  const trimmed = value.trim().toUpperCase();
  return trimmed === "" ? undefined : trimmed;
}

export function normalizeCode(value: string): string {
  return value.trim().toUpperCase();
}

export function assertPositiveCount(value: number, label = "Count"): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be greater than zero.`);
  }
  return value;
}

export function assertNonNegativeMoney(value: number, label = "Amount"): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be zero or greater.`);
  }
  return Math.round(value);
}

export function assertPositiveMoney(value: number, label = "Amount"): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be greater than zero.`);
  }
  return Math.round(value);
}

export function assertPercentage(value: number, label = "Percentage"): number {
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new Error(`${label} must be between 0 and 100.`);
  }
  return value;
}

export function assertCurrency(currency: string): string {
  if (currency !== CURRENCY) {
    throw new Error(`Only ${CURRENCY} orders are supported.`);
  }
  return currency;
}

export function assertDateRange(validFrom: string, validTo: string): void {
  const from = new Date(validFrom);
  const to = new Date(validTo);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    throw new Error("Enter a valid validity window.");
  }
  if (from.getTime() > to.getTime()) {
    throw new Error("The start date must be before the end date.");
  }
}

export function normalizeDateInput(value: string): string {
  const trimmed = value.trim();
  if (DATE_ONLY.test(trimmed)) {
    return new Date(`${trimmed}T00:00:00.000Z`).toISOString();
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Enter a valid date.");
  }
  return parsed.toISOString();
}

export function toDateInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

export function isDiscountValid(discount: Discount, now = new Date()): boolean {
  if (!discount.isActive || discount.deletedAt !== null) return false;
  const from = new Date(discount.validFrom);
  const to = new Date(discount.validTo);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return false;
  if (now.getTime() < from.getTime() || now.getTime() > to.getTime()) return false;
  if (discount.usageLimit !== null && discount.usedCount >= discount.usageLimit) return false;
  return true;
}
