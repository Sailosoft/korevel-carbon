import { laundryDb } from "../../../db/database";
import type { AppliedDiscount, Discount, Order, OrderLine } from "../../../db/types";
import { newId, ID_PREFIX } from "../../../lib/ids";
import { multiplyMoney, percentageOf } from "../../../lib/money";
import {
  computeDiscountAmount,
  computeEligibleBase,
  computeOrderTotals,
  lineNetOf,
} from "../../../lib/totals";
import { isDiscountValid } from "../../../lib/validation";
import { recordOrderEvent } from "./orderEventService";

export type RecalculateResult = {
  order: Order;
  lines: OrderLine[];
  appliedDiscounts: AppliedDiscount[];
};

async function loadTargets(
  discountId: string,
): Promise<{ serviceIds: Set<string>; itemIds: Set<string> }> {
  const [serviceRows, itemRows] = await Promise.all([
    laundryDb.discountServices.where("discountId").equals(discountId).toArray(),
    laundryDb.discountItems.where("discountId").equals(discountId).toArray(),
  ]);
  return {
    serviceIds: new Set(serviceRows.map((row) => row.serviceId)),
    itemIds: new Set(itemRows.map((row) => row.itemId)),
  };
}

async function loadOrderApplications(
  orderId: string,
  lines: OrderLine[],
): Promise<AppliedDiscount[]> {
  const lineIds = new Set(lines.map((line) => line.id));
  const all = await laundryDb.appliedDiscounts.toArray();
  return all.filter(
    (applied) =>
      applied.orderId === orderId ||
      (applied.orderLineId !== undefined && lineIds.has(applied.orderLineId)),
  );
}

export async function recalculateOrderWithin(
  orderId: string,
  nowIso = new Date().toISOString(),
): Promise<RecalculateResult> {
  const order = await laundryDb.orders.get(orderId);
  if (!order) {
    throw new Error("This order no longer exists.");
  }

  const allLines = await laundryDb.orderLines.where("orderId").equals(orderId).toArray();
  const lines = allLines.filter((line) => line.deletedAt === null);
  const applied = await loadOrderApplications(orderId, lines);

  const discountCache = new Map<string, Discount | undefined>();
  const getDiscount = async (id: string): Promise<Discount | undefined> => {
    if (!discountCache.has(id)) {
      discountCache.set(id, await laundryDb.discounts.get(id));
    }
    return discountCache.get(id);
  };

  const removed: AppliedDiscount[] = [];
  const lineApplications = new Map<string, AppliedDiscount[]>();
  for (const application of applied) {
    if (application.orderLineId === undefined) continue;
    const list = lineApplications.get(application.orderLineId) ?? [];
    list.push(application);
    lineApplications.set(application.orderLineId, list);
  }

  const recomputedLines: OrderLine[] = [];
  const keptByLine: AppliedDiscount[] = [];

  for (const line of lines) {
    const applications = (lineApplications.get(line.id) ?? []).sort((a, b) =>
      a.appliedAt.localeCompare(b.appliedAt),
    );
    const gross = multiplyMoney(line.unitPriceSnapshot, line.count);
    let remaining = gross;
    let lineDiscount = 0;

    for (const application of applications) {
      const discount = await getDiscount(application.discountId);
      if (!discount || discount.deletedAt !== null || !isDiscountValid(discount)) {
        removed.push(application);
        continue;
      }
      if (discount.appliesTo !== "OrderLine") {
        removed.push(application);
        continue;
      }
      const amount = Math.min(remaining, computeDiscountAmount(discount, remaining));
      if (amount <= 0) {
        removed.push(application);
        continue;
      }
      const next = amount === application.amount ? application : { ...application, amount };
      if (next !== application) {
        await laundryDb.appliedDiscounts.put(next);
      }
      remaining -= amount;
      lineDiscount += amount;
      keptByLine.push(next);
    }

    const lineNet = Math.max(0, gross - lineDiscount);
    const taxAmount = percentageOf(lineNet, line.taxRate);
    const recomputed: OrderLine = {
      ...line,
      discountAmount: lineDiscount,
      taxAmount,
      lineTotal: lineNet + taxAmount,
      updatedAt: nowIso,
    };
    if (
      recomputed.discountAmount !== line.discountAmount ||
      recomputed.taxAmount !== line.taxAmount ||
      recomputed.lineTotal !== line.lineTotal
    ) {
      await laundryDb.orderLines.put(recomputed);
    }
    recomputedLines.push(recomputed);
  }

  const orderApplications = applied
    .filter((application) => application.orderLineId === undefined)
    .sort((a, b) => a.appliedAt.localeCompare(b.appliedAt));

  let remainingPool = recomputedLines.reduce((sum, line) => sum + lineNetOf(line), 0);
  const keptOrderLevel: AppliedDiscount[] = [];

  for (const application of orderApplications) {
    const discount = await getDiscount(application.discountId);
    if (!discount || discount.deletedAt !== null || !isDiscountValid(discount)) {
      removed.push(application);
      continue;
    }
    if (discount.appliesTo === "OrderLine") {
      removed.push(application);
      continue;
    }
    const targets = await loadTargets(discount.id);
    const base = computeEligibleBase(
      discount.appliesTo,
      recomputedLines,
      targets.serviceIds,
      targets.itemIds,
    );
    const amount = Math.min(remainingPool, computeDiscountAmount(discount, base));
    if (amount <= 0) {
      removed.push(application);
      continue;
    }
    const next = amount === application.amount ? application : { ...application, amount };
    if (next !== application) {
      await laundryDb.appliedDiscounts.put(next);
    }
    remainingPool -= amount;
    keptOrderLevel.push(next);
  }

  if (removed.length > 0) {
    await laundryDb.appliedDiscounts.bulkDelete(removed.map((application) => application.id));
  }

  const finalApplied = [...keptByLine, ...keptOrderLevel];
  const totals = computeOrderTotals(order, recomputedLines, finalApplied);
  const updatedOrder: Order = {
    ...order,
    subtotal: totals.subtotal,
    taxTotal: totals.taxTotal,
    discountTotal: totals.discountTotal,
    total: totals.total,
    updatedAt: nowIso,
  };
  await laundryDb.orders.put(updatedOrder);

  return { order: updatedOrder, lines: recomputedLines, appliedDiscounts: finalApplied };
}

export async function recalculateOrder(orderId: string): Promise<RecalculateResult> {
  return laundryDb.transaction(
    "rw",
    [
      laundryDb.orders,
      laundryDb.orderLines,
      laundryDb.appliedDiscounts,
      laundryDb.discounts,
      laundryDb.discountServices,
      laundryDb.discountItems,
    ],
    async () => recalculateOrderWithin(orderId),
  );
}

export async function applyDiscount(
  orderId: string,
  discountId: string,
  orderLineId?: string,
): Promise<AppliedDiscount> {
  const applied = await laundryDb.transaction(
    "rw",
    [
      laundryDb.orders,
      laundryDb.orderLines,
      laundryDb.appliedDiscounts,
      laundryDb.discounts,
      laundryDb.discountServices,
      laundryDb.discountItems,
    ],
    async () => {
      const order = await laundryDb.orders.get(orderId);
      if (!order || order.deletedAt !== null) {
        throw new Error("This order no longer exists.");
      }
      if (order.status !== "Draft") {
        throw new Error("Discounts can only be changed while the order is a draft.");
      }

      const discount = await laundryDb.discounts.get(discountId);
      if (!discount || discount.deletedAt !== null) {
        throw new Error("This discount no longer exists.");
      }
      if (!isDiscountValid(discount)) {
        throw new Error("This discount is not currently valid.");
      }

      const lines = (
        await laundryDb.orderLines.where("orderId").equals(orderId).toArray()
      ).filter((line) => line.deletedAt === null);
      if (lines.length === 0) {
        throw new Error("Add at least one line before applying a discount.");
      }

      const existing = await loadOrderApplications(orderId, lines);
      if (existing.some((application) => application.discountId === discountId)) {
        throw new Error(`${discount.code} is already applied to this order.`);
      }

      const now = new Date().toISOString();
      const application: AppliedDiscount = {
        id: newId(ID_PREFIX.appliedDiscount),
        discountId,
        amount: 0,
        currency: order.currency,
        appliedAt: now,
        createdAt: now,
      };

      let base = 0;
      if (discount.appliesTo === "OrderLine") {
        if (!orderLineId) {
          throw new Error("Choose an order line for this discount.");
        }
        const line = lines.find((candidate) => candidate.id === orderLineId);
        if (!line) {
          throw new Error("Choose a valid order line for this discount.");
        }
        base = Math.max(0, multiplyMoney(line.unitPriceSnapshot, line.count) - line.discountAmount);
        application.orderLineId = line.id;
      } else {
        const targets = await loadTargets(discount.id);
        if (discount.appliesTo === "Service" && targets.serviceIds.size === 0) {
          throw new Error("This service discount has no target services.");
        }
        if (discount.appliesTo === "Item" && targets.itemIds.size === 0) {
          throw new Error("This item discount has no target items.");
        }
        base = computeEligibleBase(
          discount.appliesTo,
          lines,
          targets.serviceIds,
          targets.itemIds,
        );
        application.orderId = order.id;
      }

      const amount = computeDiscountAmount(discount, base);
      if (amount <= 0) {
        throw new Error("There is no eligible amount for this discount on the current lines.");
      }
      application.amount = amount;
      await laundryDb.appliedDiscounts.add(application);

      const result = await recalculateOrderWithin(order.id);
      return (
        result.appliedDiscounts.find((candidate) => candidate.id === application.id) ?? application
      );
    },
  );

  await recordOrderEvent(orderId, "DiscountApplied", "Discount applied to the order.");
  return applied;
}

export async function removeDiscount(appliedId: string): Promise<void> {
  let eventOrderId: string | null = null;
  await laundryDb.transaction(
    "rw",
    [
      laundryDb.orders,
      laundryDb.orderLines,
      laundryDb.appliedDiscounts,
      laundryDb.discounts,
      laundryDb.discountServices,
      laundryDb.discountItems,
    ],
    async () => {
      const application = await laundryDb.appliedDiscounts.get(appliedId);
      if (!application) {
        throw new Error("This applied discount no longer exists.");
      }

      let orderId = application.orderId;
      if (!orderId && application.orderLineId) {
        const line = await laundryDb.orderLines.get(application.orderLineId);
        orderId = line?.orderId;
      }
      if (!orderId) {
        throw new Error("Could not resolve the order for this discount.");
      }
      eventOrderId = orderId;
      const order = await laundryDb.orders.get(orderId);
      if (!order || order.deletedAt !== null) {
        throw new Error("This order no longer exists.");
      }
      if (order.status !== "Draft") {
        throw new Error("Discounts can only be changed while the order is a draft.");
      }

      await laundryDb.appliedDiscounts.delete(appliedId);
      await recalculateOrderWithin(orderId);
    },
  );

  if (eventOrderId) {
    await recordOrderEvent(eventOrderId, "DiscountRemoved", "Discount removed from the order.");
  }
}
