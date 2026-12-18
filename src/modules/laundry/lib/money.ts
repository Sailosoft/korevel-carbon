export const CURRENCY = "PHP";

export const DEFAULT_TAX_RATE = 0;

const MONEY_FORMATTER = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: CURRENCY,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function toMinor(pesos: number): number {
  return Math.round(pesos * 100);
}

export function fromMinor(minor: number): number {
  return minor / 100;
}

export function parseMoneyToMinor(raw: string, label = "Amount"): number {
  const cleaned = raw.replace(/[,\s]/g, "");
  if (cleaned === "") {
    throw new Error(`${label} is required.`);
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be a non-negative number.`);
  }
  return Math.round(value * 100);
}

export function multiplyMoney(unitMinor: number, count: number): number {
  return Math.round(unitMinor * count);
}

export function percentageOf(amountMinor: number, percentage: number): number {
  return Math.round((amountMinor * percentage) / 100);
}

export function clampMoney(amount: number, min: number, max: number): number {
  return Math.min(Math.max(amount, min), max);
}

export function formatMoney(minor: number, currency = CURRENCY): string {
  if (currency === CURRENCY) return MONEY_FORMATTER.format(fromMinor(minor));
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(fromMinor(minor));
}

export function formatMoneyInput(minor: number): string {
  return fromMinor(minor).toFixed(2);
}
