import { isDiscountValid } from "./validation";
import { multiplyMoney, percentageOf } from "./money";
import type {
  AppliedDiscount,
  Discount,
  DiscountScope,
  Order,
  OrderLine,
  Payment,
  Refund,
} from "../db/types";

export type LineTotals = {
  lineNet: number;
  taxAmount: number;
  lineTotal: number;
};

export type OrderTotals = {
  subtotal: number;
  taxTotal: number;
  discountTotal: number;
  lineDiscountTotal: number;
  total: number;
};

export type OrderFinancials = {
  paidTotal: number;
  refundedTotal: number;
  outstanding: number;
  authorizedTotal: number;
  pendingTotal: number;
};

export function lineNetOf(line: Pick<OrderLine, "unitPriceSnapshot" | "count" | "discountAmount">): number {
  return Math.max(0, multiplyMoney(line.unitPriceSnapshot, line.count) - line.discountAmount);
}

export function computeLineTotals(input: {
  unitPrice: number;
  count: number;
  taxRate: number;
  lineDiscount?: number;
}): LineTotals {
  const gross = multiplyMoney(input.unitPrice, input.count);
  const lineNet = Math.max(0, gross - (input.lineDiscount ?? 0));
  const taxAmount = percentageOf(lineNet, input.taxRate);
  return { lineNet, taxAmount, lineTotal: lineNet + taxAmount };
}

export function computeEligibleBase(
  scope: DiscountScope,
  lines: OrderLine[],
  serviceIds: ReadonlySet<string>,
  itemIds: ReadonlySet<string>,
): number {
  let base = 0;
  for (const line of lines) {
    if (scope === "Service") {
      if (line.lineType === "Service" && line.serviceId && serviceIds.has(line.serviceId)) {
        base += lineNetOf(line);
      }
      continue;
    }
    if (scope === "Item") {
      if (line.lineType === "Item" && line.itemId && itemIds.has(line.itemId)) {
        base += lineNetOf(line);
      }
      continue;
    }
    if (scope === "Order" || scope === "OrderLine") {
      base += lineNetOf(line);
    }
  }
  return base;
}

export function computeDiscountAmount(discount: Discount, eligibleBase: number): number {
  if (eligibleBase <= 0) return 0;
  if (discount.type === "Percentage") {
    const percentage = discount.percentage ?? 0;
    return Math.min(eligibleBase, Math.max(0, percentageOf(eligibleBase, percentage)));
  }
  const amount = discount.amount ?? 0;
  return Math.min(eligibleBase, Math.max(0, amount));
}

export function computeOrderTotals(
  order: Pick<Order, "shippingFee">,
  lines: OrderLine[],
  appliedDiscounts: AppliedDiscount[],
): OrderTotals {
  let subtotal = 0;
  let taxTotal = 0;
  let lineDiscountTotal = 0;

  for (const line of lines) {
    subtotal += lineNetOf(line);
    taxTotal += line.taxAmount;
    lineDiscountTotal += line.discountAmount;
  }

  const discountTotal = appliedDiscounts
    .filter((applied) => applied.orderLineId === undefined)
    .reduce((sum, applied) => sum + applied.amount, 0);

  return {
    subtotal,
    taxTotal,
    discountTotal,
    lineDiscountTotal,
    total: subtotal - discountTotal + taxTotal + order.shippingFee,
  };
}

export function computeFinancials(
  order: Pick<Order, "total">,
  payments: Payment[],
  refunds: Refund[],
): OrderFinancials {
  const paidTotal = payments
    .filter(
      (payment) =>
        payment.paidAt !== null &&
        (payment.status === "Paid" ||
          payment.status === "PartiallyRefunded" ||
          payment.status === "Refunded"),
    )
    .reduce((sum, payment) => sum + payment.amount, 0);
  const authorizedTotal = payments
    .filter((payment) => payment.status === "Authorized")
    .reduce((sum, payment) => sum + payment.amount, 0);
  const pendingTotal = payments
    .filter((payment) => payment.status === "Pending")
    .reduce((sum, payment) => sum + payment.amount, 0);
  const refundedTotal = refunds
    .filter((refund) => refund.status === "Completed")
    .reduce((sum, refund) => sum + refund.amount, 0);
  const outstanding = Math.max(0, order.total - (paidTotal - refundedTotal));

  return { paidTotal, refundedTotal, outstanding, authorizedTotal, pendingTotal };
}

export function isAppliedDiscountStillValid(
  discount: Discount | undefined,
  now = new Date(),
): boolean {
  if (!discount) return false;
  return isDiscountValid(discount, now);
}
