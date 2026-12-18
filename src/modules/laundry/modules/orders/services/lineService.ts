import { laundryDb } from "../../../db/database";
import type { Order, OrderLine, OrderLineStatus } from "../../../db/types";
import { ID_PREFIX, newId } from "../../../lib/ids";
import { CURRENCY } from "../../../lib/money";
import { computeLineTotals } from "../../../lib/totals";
import { assertPercentage, assertPositiveCount } from "../../../lib/validation";
import { completeServiceLine, reverseStockForLineWithin } from "../../inventory/services/stockService";
import { getSettings } from "../../settings/services/settingsService";
import { assertPermission } from "../../auth/services/actor";
import type { LineInput, LineUpdateInput } from "../types";
import { recordOrderEvent } from "./orderEventService";
import { recalculateOrderWithin, syncAutomaticDiscounts } from "./orderTotalsService";

const LINE_ORDER: OrderLineStatus[] = ["Received", "InProgress", "Ready", "Claimed"];

type NormalizedConsumable = {
  itemId: string;
  quantity: number;
};

function normalizeConsumables(inputs: LineInput["consumables"]): NormalizedConsumable[] {
  const byItem = new Map<string, number>();
  for (const input of inputs ?? []) {
    if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
      throw new Error("Consumed item quantities must be greater than zero.");
    }
    byItem.set(input.itemId, (byItem.get(input.itemId) ?? 0) + input.quantity);
  }
  return Array.from(byItem.entries()).map(([itemId, quantity]) => ({ itemId, quantity }));
}

function assertTransition(
  lineType: OrderLine["lineType"],
  from: OrderLineStatus,
  to: OrderLineStatus,
): void {
  if (lineType !== "Service") {
    throw new Error("Only service lines can change fulfillment status.");
  }
  if (from === to) return;
  if (from === "Claimed" || from === "Cancelled") {
    throw new Error(`A ${from.toLowerCase()} line cannot change status.`);
  }
  if (to === "Cancelled") return;

  const fromIndex = LINE_ORDER.indexOf(from);
  const toIndex = LINE_ORDER.indexOf(to);
  if (fromIndex < 0 || toIndex !== fromIndex + 1) {
    throw new Error(`Cannot move a line from ${from} to ${to}.`);
  }
}

async function loadDraftOrder(orderId: string): Promise<Order> {
  const order = await laundryDb.orders.get(orderId);
  if (!order || order.deletedAt !== null) {
    throw new Error("This order no longer exists.");
  }
  if (order.status !== "Draft") {
    throw new Error("Lines can only be changed while the order is a draft.");
  }
  return order;
}

export async function addLine(orderId: string, input: LineInput): Promise<OrderLine> {
  await assertPermission("orders.manage");
  const created = await laundryDb.transaction(
    "rw",
    [
      laundryDb.orders,
      laundryDb.orderLines,
      laundryDb.appliedDiscounts,
      laundryDb.discounts,
      laundryDb.discountServices,
      laundryDb.discountItems,
      laundryDb.services,
      laundryDb.items,
      laundryDb.serviceConsumables,
      laundryDb.orderLineConsumables,
    ],
    async () => {
      const order = await loadDraftOrder(orderId);
      const count = assertPositiveCount(input.count, "Count");
      const settings = await getSettings();
      const taxRate =
        input.taxRate === undefined
          ? settings.defaultTaxRate
          : assertPercentage(input.taxRate, "Tax rate");
      const now = new Date().toISOString();

      const base = {
        id: newId(ID_PREFIX.line),
        orderId: order.id,
        count,
        discountAmount: 0,
        taxRate,
        taxAmount: 0,
        lineTotal: 0,
        unitCostSnapshot: 0,
        estimatedMinutesSnapshot: null,
        startedAt: null,
        readyAt: null,
        claimedAt: null,
        dueAt: null,
        currency: CURRENCY,
        status: "Received" as OrderLineStatus,
        consumptionPostedAt: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };

      let line: OrderLine;
      let recipeRows: NormalizedConsumable[] = [];
      if (input.lineType === "Service") {
        if (!input.serviceId) {
          throw new Error("Choose a service for this line.");
        }
        const service = await laundryDb.services.get(input.serviceId);
        if (!service || service.deletedAt !== null) {
          throw new Error("This service no longer exists.");
        }
        if (!service.isActive) {
          throw new Error("Only active services can be added to an order.");
        }
        if (input.consumables === undefined) {
          const recipe = await laundryDb.serviceConsumables
            .where("serviceId")
            .equals(service.id)
            .toArray();
          recipeRows = recipe.map((row) => ({ itemId: row.itemId, quantity: row.quantity }));
        } else {
          recipeRows = normalizeConsumables(input.consumables);
        }
        let recipeCost = 0;
        for (const row of recipeRows) {
          const item = await laundryDb.items.get(row.itemId);
          if (!item || item.deletedAt !== null) {
            throw new Error("A consumed item for this service no longer exists.");
          }
          recipeCost += row.quantity * (item.cost ?? 0);
        }
        line = {
          ...base,
          lineType: "Service",
          serviceId: service.id,
          description: service.name,
          unitPriceSnapshot: service.value,
          unitCostSnapshot: (service.cost ?? 0) + recipeCost,
          consumablesSnapshotAt: now,
        };
      } else if (input.lineType === "Item") {
        if (!input.itemId) {
          throw new Error("Choose an item for this line.");
        }
        const item = await laundryDb.items.get(input.itemId);
        if (!item || item.deletedAt !== null) {
          throw new Error("This item no longer exists.");
        }
        if (!item.isActive) {
          throw new Error("Only active items can be added to an order.");
        }
        line = {
          ...base,
          lineType: "Item",
          itemId: item.id,
          description: item.name,
          unitPriceSnapshot: item.value,
          unitCostSnapshot: item.cost ?? 0,
        };
      } else {
        const description = (input.description ?? "").trim();
        if (description === "") {
          throw new Error("Enter a description for the custom line.");
        }
        if (
          input.unitPriceMinor === undefined ||
          !Number.isFinite(input.unitPriceMinor) ||
          input.unitPriceMinor < 0
        ) {
          throw new Error("Custom lines need a non-negative unit price.");
        }
        line = {
          ...base,
          lineType: "Custom",
          description,
          unitPriceSnapshot: Math.round(input.unitPriceMinor),
        };
      }

      const totals = computeLineTotals({
        unitPrice: line.unitPriceSnapshot,
        count: line.count,
        taxRate: line.taxRate,
        lineDiscount: 0,
      });
      line.taxAmount = totals.taxAmount;
      line.lineTotal = totals.lineTotal;

      await laundryDb.orderLines.add(line);
      if (line.lineType === "Service" && recipeRows.length > 0) {
        await laundryDb.orderLineConsumables.bulkPut(
          recipeRows.map((row) => ({
            id: newId(ID_PREFIX.lineConsumable),
            orderLineId: line.id,
            itemId: row.itemId,
            quantity: row.quantity,
            createdAt: now,
            updatedAt: now,
          })),
        );
      }
      await recalculateOrderWithin(orderId);
      return line;
    },
  );

  await recordOrderEvent(orderId, "LineAdded", `${created.description} added.`, {
    orderLineId: created.id,
  });
  try {
    await syncAutomaticDiscounts(orderId);
  } catch (cause) {
    console.warn("Automatic discount sync failed", cause);
  }
  return created;
}

export async function updateLine(lineId: string, input: LineUpdateInput): Promise<OrderLine> {
  await assertPermission("orders.manage");
  const updated = await laundryDb.transaction(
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
      const line = await laundryDb.orderLines.get(lineId);
      if (!line || line.deletedAt !== null) {
        throw new Error("This line no longer exists.");
      }
      await loadDraftOrder(line.orderId);

      const count = input.count === undefined ? line.count : assertPositiveCount(input.count, "Count");
      const taxRate =
        input.taxRate === undefined ? line.taxRate : assertPercentage(input.taxRate, "Tax rate");
      const totals = computeLineTotals({
        unitPrice: line.unitPriceSnapshot,
        count,
        taxRate,
        lineDiscount: line.discountAmount,
      });

      const next: OrderLine = {
        ...line,
        count,
        taxRate,
        taxAmount: totals.taxAmount,
        lineTotal: totals.lineTotal,
        updatedAt: new Date().toISOString(),
      };
      await laundryDb.orderLines.put(next);
      const result = await recalculateOrderWithin(line.orderId);
      return result.lines.find((candidate) => candidate.id === lineId) ?? next;
    },
  );

  await recordOrderEvent(updated.orderId, "LineUpdated", `${updated.description} updated.`, {
    orderLineId: updated.id,
  });
  try {
    await syncAutomaticDiscounts(updated.orderId);
  } catch (cause) {
    console.warn("Automatic discount sync failed", cause);
  }
  return updated;
}

export async function updateLineConsumables(
  lineId: string,
  inputs: NonNullable<LineInput["consumables"]>,
): Promise<void> {
  const normalized = normalizeConsumables(inputs);
  const saved = await laundryDb.transaction(
    "rw",
    [
      laundryDb.orders,
      laundryDb.orderLines,
      laundryDb.orderLineConsumables,
      laundryDb.items,
      laundryDb.stockMovements,
    ],
    async () => {
      const line = await laundryDb.orderLines.get(lineId);
      if (!line || line.deletedAt !== null) {
        throw new Error("This line no longer exists.");
      }
      if (line.lineType !== "Service") {
        throw new Error("Only service lines have consumed items.");
      }
      const order = await laundryDb.orders.get(line.orderId);
      if (!order || order.deletedAt !== null) {
        throw new Error("This order no longer exists.");
      }

      const canEdit =
        order.status === "Draft" ||
        (order.status === "Confirmed" &&
          line.status === "Received" &&
          line.consumptionPostedAt === null);
      if (!canEdit) {
        throw new Error(
          "Consumed items can only be edited on drafts or confirmed lines that have not started.",
        );
      }

      const existingMovement = await laundryDb.stockMovements
        .where("[sourceLineId+type]")
        .equals([line.id, "ServiceConsumption"])
        .first();
      if (existingMovement) {
        throw new Error("Stock has already been consumed for this line.");
      }

      for (const row of normalized) {
        const item = await laundryDb.items.get(row.itemId);
        if (!item || item.deletedAt !== null) {
          throw new Error("One of the selected items no longer exists.");
        }
      }

      const now = new Date().toISOString();
      await laundryDb.orderLineConsumables.where("orderLineId").equals(line.id).delete();
      if (normalized.length > 0) {
        await laundryDb.orderLineConsumables.bulkPut(
          normalized.map((row) => ({
            id: newId(ID_PREFIX.lineConsumable),
            orderLineId: line.id,
            itemId: row.itemId,
            quantity: row.quantity,
            createdAt: now,
            updatedAt: now,
          })),
        );
      }
      await laundryDb.orderLines.put({
        ...line,
        consumablesSnapshotAt: now,
        updatedAt: now,
      });
      return { orderId: line.orderId, description: line.description };
    },
  );

  await recordOrderEvent(
    saved.orderId,
    "LineUpdated",
    `Consumed items for ${saved.description} updated.`,
  );
}

export async function removeLine(lineId: string): Promise<void> {
  await assertPermission("orders.manage");
  const peek = await laundryDb.orderLines.get(lineId);
  await laundryDb.transaction(
    "rw",
    [
      laundryDb.orders,
      laundryDb.orderLines,
      laundryDb.appliedDiscounts,
      laundryDb.discounts,
      laundryDb.discountServices,
      laundryDb.discountItems,
      laundryDb.orderLineConsumables,
    ],
    async () => {
      const line = await laundryDb.orderLines.get(lineId);
      if (!line || line.deletedAt !== null) {
        throw new Error("This line no longer exists.");
      }
      await loadDraftOrder(line.orderId);

      const now = new Date().toISOString();
      await laundryDb.orderLines.put({ ...line, deletedAt: now, updatedAt: now });
      await laundryDb.appliedDiscounts.where("orderLineId").equals(lineId).delete();
      await recalculateOrderWithin(line.orderId);
    },
  );

  if (peek) {
    await recordOrderEvent(peek.orderId, "LineRemoved", `${peek.description} removed.`, {
      orderLineId: peek.id,
    });
    try {
      await syncAutomaticDiscounts(peek.orderId);
    } catch (cause) {
      console.warn("Automatic discount sync failed", cause);
    }
  }
}

export async function transitionLine(lineId: string, target: OrderLineStatus): Promise<void> {
  await assertPermission("fulfillment.manage");
  const peek = await laundryDb.orderLines.get(lineId);
  if (!peek || peek.deletedAt !== null) {
    throw new Error("This line no longer exists.");
  }
  if (peek.lineType !== "Service") {
    throw new Error("Only service lines can change fulfillment status.");
  }

  if (target === "Ready") {
    await completeServiceLine(lineId);
    await recordOrderEvent(
      peek.orderId,
      "LineStatusChanged",
      `${peek.description} moved to Ready.`,
      { orderLineId: peek.id },
    );
    try {
      const { syncGarmentsForLine } = await import("../../garments/services/garmentService");
      await syncGarmentsForLine(lineId, "Ready");
    } catch (cause) {
      console.warn("Garment sync failed", cause);
    }
    return;
  }

  if (target === "Cancelled") {
    const result = await laundryDb.transaction(
      "rw",
      [
        laundryDb.orders,
        laundryDb.orderLines,
        laundryDb.items,
        laundryDb.stockMovements,
        laundryDb.appliedDiscounts,
        laundryDb.discounts,
        laundryDb.discountServices,
        laundryDb.discountItems,
        laundryDb.orderLineConsumables,
      ],
      async () => {
        const line = await laundryDb.orderLines.get(lineId);
        if (!line || line.deletedAt !== null) throw new Error("This line no longer exists.");
        const order = await laundryDb.orders.get(line.orderId);
        if (!order || order.deletedAt !== null) throw new Error("This order no longer exists.");
        if (order.status !== "Confirmed") {
          throw new Error("Line progress is only available on confirmed orders.");
        }
        assertTransition(line.lineType, line.status, target);
        const now = new Date().toISOString();
        const reversal = await reverseStockForLineWithin(line.id, "Line cancelled");
        await laundryDb.orderLines.put({ ...line, status: "Cancelled", updatedAt: now });
        const removed = await laundryDb.appliedDiscounts
          .where("orderLineId")
          .equals(line.id)
          .toArray();
        for (const application of removed) {
          const discount = await laundryDb.discounts.get(application.discountId);
          if (discount) {
            await laundryDb.discounts.put({
              ...discount,
              usedCount: Math.max(0, discount.usedCount - 1),
              updatedAt: now,
            });
          }
          await laundryDb.appliedDiscounts.delete(application.id);
        }
        await recalculateOrderWithin(order.id);
        return { orderId: order.id, restored: reversal.count };
      },
    );
    await recordOrderEvent(
      result.orderId,
      "LineStatusChanged",
      `${peek.description} cancelled.${result.restored > 0 ? ` Restored ${result.restored} stock movement(s).` : ""}`,
      { orderLineId: peek.id },
    );
    return;
  }

  await laundryDb.transaction("rw", laundryDb.orders, laundryDb.orderLines, async () => {
    const line = await laundryDb.orderLines.get(lineId);
    if (!line || line.deletedAt !== null) {
      throw new Error("This line no longer exists.");
    }
    const order = await laundryDb.orders.get(line.orderId);
    if (!order || order.deletedAt !== null) {
      throw new Error("This order no longer exists.");
    }
    if (order.status !== "Confirmed") {
      throw new Error("Line progress is only available on confirmed orders.");
    }
    assertTransition(line.lineType, line.status, target);
    const now = new Date().toISOString();
    const timers = {
      startedAt: target === "InProgress" ? (line.startedAt ?? now) : line.startedAt ?? null,
      readyAt: line.readyAt ?? null,
      claimedAt: target === "Claimed" ? now : line.claimedAt ?? null,
    };
    await laundryDb.orderLines.put({
      ...line,
      ...timers,
      status: target,
      updatedAt: now,
    });
  });

  await recordOrderEvent(
    peek.orderId,
    "LineStatusChanged",
    `${peek.description} moved to ${target}.`,
    { orderLineId: peek.id },
  );
  try {
    const { syncGarmentsForLine } = await import("../../garments/services/garmentService");
    await syncGarmentsForLine(lineId, target);
  } catch (cause) {
    console.warn("Garment sync failed", cause);
  }
}
