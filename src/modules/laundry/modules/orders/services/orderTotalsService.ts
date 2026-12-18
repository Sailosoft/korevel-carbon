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
import { assertPermission, resolveActor } from "../../auth/services/actor";
import type { DiscountSource } from "../../../db/types";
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
  const lines = allLines
    .filter((line) => line.deletedAt === null && line.status !== "Cancelled")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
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

export async function findDiscountByCode(code: string): Promise<Discount | null> {
  const key = code.trim().toUpperCase();
  if (key === "") return null;
  const match = await laundryDb.discounts.where("codeKey").equals(key).first();
  if (!match || match.deletedAt !== null) return null;
  return match;
}

export type ApplyDiscountOptions = {
  source?: DiscountSource;
  overrideReason?: string;
};

export async function applyDiscount(
  orderId: string,
  discountId: string,
  orderLineId?: string,
  options: ApplyDiscountOptions = {},
): Promise<AppliedDiscount> {
  await assertPermission("orders.manage");
  const actor = await resolveActor();
  const applied = await laundryDb.transaction(
    "rw",
    [
      laundryDb.orders,
      laundryDb.orderLines,
      laundryDb.appliedDiscounts,
      laundryDb.discounts,
      laundryDb.discountServices,
      laundryDb.discountItems,
      laundryDb.discountOverrides,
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
      ).filter((line) => line.deletedAt === null && line.status !== "Cancelled");
      if (lines.length === 0) {
        throw new Error("Add at least one line before applying a discount.");
      }

      const existing = await loadOrderApplications(orderId, lines);
      if (existing.some((application) => application.discountId === discountId)) {
        throw new Error(`${discount.code} is already applied to this order.`);
      }

      const existingDiscounts = await Promise.all(
        existing.map((application) => laundryDb.discounts.get(application.discountId)),
      );
      const conflicts = existing.filter((_application, index) => {
        const other = existingDiscounts[index];
        return discount.stackable === false || other?.stackable === false;
      });
      if (conflicts.length > 0) {
        const reason = (options.overrideReason ?? "").trim();
        if (reason === "") {
          throw new Error(
            "A manual override reason is required because stacking rules conflict with an existing discount.",
          );
        }
        for (const conflict of conflicts) {
          await laundryDb.appliedDiscounts.delete(conflict.id);
          await laundryDb.discountOverrides.add({
            id: newId(ID_PREFIX.discountOverride),
            orderId,
            discountId: conflict.discountId,
            action: "Replaced",
            reason,
            actorId: actor.id,
            actorName: actor.name,
            createdAt: new Date().toISOString(),
          });
        }
      }

      const now = new Date().toISOString();
      const application: AppliedDiscount = {
        id: newId(ID_PREFIX.appliedDiscount),
        discountId,
        amount: 0,
        currency: order.currency,
        source: options.source ?? "Manual",
        overrideReason: options.overrideReason ?? null,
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
      if (application.overrideReason) {
        await laundryDb.discountOverrides.add({
          id: newId(ID_PREFIX.discountOverride),
          orderId,
          discountId,
          action: "Applied",
          reason: application.overrideReason,
          actorId: actor.id,
          actorName: actor.name,
          createdAt: now,
        });
      }

      const result = await recalculateOrderWithin(order.id);
      return (
        result.appliedDiscounts.find((candidate) => candidate.id === application.id) ?? application
      );
    },
  );

  await recordOrderEvent(
    orderId,
    "DiscountApplied",
    `Discount applied (${options.source ?? "Manual"})${options.overrideReason ? ` with override reason: ${options.overrideReason}` : ""}.`,
  );
  return applied;
}

export async function syncAutomaticDiscounts(orderId: string): Promise<void> {
  let changed = false;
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
      const order = await laundryDb.orders.get(orderId);
      if (!order || order.deletedAt !== null || order.status !== "Draft") return;
      const lines = (
        await laundryDb.orderLines.where("orderId").equals(orderId).toArray()
      ).filter((line) => line.deletedAt === null && line.status !== "Cancelled");
      if (lines.length === 0) return;
      const existing = await loadOrderApplications(orderId, lines);
      const manual = existing.filter((application) => application.source !== "Automatic");
      const previousAuto = existing
        .filter((application) => application.source === "Automatic")
        .map((application) => ({
          discountId: application.discountId,
          amount: application.amount,
          orderLineId: application.orderLineId ?? null,
        }))
        .sort((a, b) => a.discountId.localeCompare(b.discountId));

      const allDiscounts = (await laundryDb.discounts.toArray()).filter(
        (discount) =>
          discount.isAutomatic &&
          !order.suppressedAutoDiscountIds?.includes(discount.id) &&
          isDiscountValid(discount) &&
          discount.appliesTo !== "OrderLine",
      );
      allDiscounts.sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100) || a.code.localeCompare(b.code));

      const existingDiscounts = await Promise.all(
        manual.map((application) => laundryDb.discounts.get(application.discountId)),
      );
      let blockedByNonStackable = existingDiscounts.some((discount) => discount?.stackable === false);
      const nextAuto: AppliedDiscount[] = [];
      const now = new Date().toISOString();
      let remainingPool = lines.reduce((sum, line) => sum + lineNetOf(line), 0);
      for (const discount of allDiscounts) {
        if (discount.stackable === false) {
          if (manual.length > 0 || nextAuto.length > 0) continue;
        } else if (blockedByNonStackable) {
          continue;
        }
        const targets = await loadTargets(discount.id);
        const base = computeEligibleBase(
          discount.appliesTo,
          lines,
          targets.serviceIds,
          targets.itemIds,
        );
        const amount = Math.min(remainingPool, computeDiscountAmount(discount, base));
        if (amount <= 0) continue;
        const application: AppliedDiscount = {
          id: newId(ID_PREFIX.appliedDiscount),
          discountId: discount.id,
          orderId,
          amount,
          currency: order.currency,
          source: "Automatic",
          overrideReason: null,
          appliedAt: now,
          createdAt: now,
        };
        nextAuto.push(application);
        remainingPool -= amount;
        if (discount.stackable === false) blockedByNonStackable = true;
      }

      const nextSignature = nextAuto
        .map((application) => `${application.discountId}:${application.amount}:${application.orderLineId ?? ""}`)
        .sort()
        .join("|");
      const previousSignature = previousAuto
        .map((application) => `${application.discountId}:${application.amount}:${application.orderLineId ?? ""}`)
        .join("|");
      changed = nextSignature !== previousSignature;
      if (!changed) return;

      const toDelete = existing.filter((application) => application.source === "Automatic");
      if (toDelete.length > 0) {
        await laundryDb.appliedDiscounts.bulkDelete(toDelete.map((application) => application.id));
      }
      if (nextAuto.length > 0) {
        await laundryDb.appliedDiscounts.bulkPut(nextAuto);
      }
      await recalculateOrderWithin(orderId);
    },
  );
  if (changed) {
    await recordOrderEvent(orderId, "DiscountApplied", "Automatic promotions updated.");
  }
}

export async function removeDiscount(appliedId: string, overrideReason?: string): Promise<void> {
  await assertPermission("orders.manage");
  const actor = await resolveActor();
  let eventOrderId: string | null = null;
  let removedName = "Discount";
  let removedAuto = false;
  await laundryDb.transaction(
    "rw",
    [
      laundryDb.orders,
      laundryDb.orderLines,
      laundryDb.appliedDiscounts,
      laundryDb.discounts,
      laundryDb.discountServices,
      laundryDb.discountItems,
      laundryDb.discountOverrides,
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
      const discount = await laundryDb.discounts.get(application.discountId);
      removedName = discount?.code ?? "Discount";
      removedAuto = application.source === "Automatic" || discount?.isAutomatic === true;
      if (removedAuto) {
        const reason = (overrideReason ?? "").trim();
        if (reason === "") {
          throw new Error("A manual override reason is required to remove an automatic discount.");
        }
        const suppressed = new Set(order.suppressedAutoDiscountIds ?? []);
        suppressed.add(application.discountId);
        await laundryDb.orders.put({
          ...order,
          suppressedAutoDiscountIds: Array.from(suppressed),
          updatedAt: new Date().toISOString(),
        });
        await laundryDb.discountOverrides.add({
          id: newId(ID_PREFIX.discountOverride),
          orderId,
          discountId: application.discountId,
          action: "Removed",
          reason,
          actorId: actor.id,
          actorName: actor.name,
          createdAt: new Date().toISOString(),
        });
      }

      await laundryDb.appliedDiscounts.delete(appliedId);
      await recalculateOrderWithin(orderId);
    },
  );

  if (eventOrderId) {
    await recordOrderEvent(
      eventOrderId,
      "DiscountRemoved",
      `${removedName} removed${overrideReason ? ` with override reason: ${overrideReason}` : ""}.`,
    );
  }
}
