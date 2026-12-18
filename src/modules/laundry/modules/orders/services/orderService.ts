import { laundryDb } from "../../../db/database";
import type { AppliedDiscount, Order, OrderLine } from "../../../db/types";
import { ID_PREFIX, newId } from "../../../lib/ids";
import { CURRENCY } from "../../../lib/money";
import { assertCurrency } from "../../../lib/validation";
import { postItemSaleWithin, reverseStockForOrderWithin } from "../../inventory/services/stockService";
import { getSettings } from "../../settings/services/settingsService";
import { assertPermission } from "../../auth/services/actor";
import type { OrderHeaderInput } from "../types";
import { generateOrderNumber } from "./orderNumber";
import { recordOrderEvent } from "./orderEventService";
import { recalculateOrderWithin } from "./orderTotalsService";

function trackingToken(): string {
  return `trk_${crypto.randomUUID().replace(/-/g, "")}`;
}

const CANCELLABLE_STATUSES = new Set(["Draft", "Pending", "Confirmed"]);

function assertLineShape(line: OrderLine): void {
  if (line.count <= 0) {
    throw new Error(`${line.description}: count must be greater than zero.`);
  }
  if (line.currency !== CURRENCY) {
    throw new Error("All order lines must use PHP.");
  }
  if (line.lineType === "Service") {
    if (!line.serviceId || line.itemId) {
      throw new Error(`${line.description}: a service line needs a service and no item.`);
    }
    return;
  }
  if (line.lineType === "Item") {
    if (!line.itemId || line.serviceId) {
      throw new Error(`${line.description}: an item line needs an item and no service.`);
    }
    return;
  }
  if (line.serviceId || line.itemId || line.description.trim() === "") {
    throw new Error("A custom line needs a description and no service or item.");
  }
}

export async function createDraft(customerId: string): Promise<Order> {
  await assertPermission("orders.manage");
  const order = await laundryDb.transaction(
    "rw",
    laundryDb.customers,
    laundryDb.orders,
    async () => {
      const customer = await laundryDb.customers.get(customerId);
      if (!customer || customer.deletedAt !== null) {
        throw new Error("Select a valid customer for the order.");
      }

      const now = new Date().toISOString();
      const next: Order = {
        id: newId(ID_PREFIX.order),
        orderNumber: await generateOrderNumber(),
        customerId: customer.id,
        status: "Draft",
        currency: CURRENCY,
        subtotal: 0,
        discountTotal: 0,
        taxTotal: 0,
        shippingFee: 0,
        total: 0,
        allowNegativeStock: false,
        dueAt: null,
        estimatedMinutesTotal: null,
        trackingToken: trackingToken(),
        sourceOrderId: null,
        loyaltyAwardedAt: null,
        suppressedAutoDiscountIds: [],
        confirmedAt: null,
        fulfilledAt: null,
        cancelledAt: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await laundryDb.orders.add(next);
      return { order: next, customerName: customer.name };
    },
  );

  await recordOrderEvent(
    order.order.id,
    "OrderCreated",
    `Order created for ${order.customerName}.`,
  );
  return order.order;
}

export async function updateOrderHeader(
  orderId: string,
  input: OrderHeaderInput,
): Promise<Order> {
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
      laundryDb.customers,
    ],
    async () => {
      const order = await laundryDb.orders.get(orderId);
      if (!order || order.deletedAt !== null) {
        throw new Error("This order no longer exists.");
      }
      if (order.status !== "Draft") {
        throw new Error("Only draft orders can be edited.");
      }

      if (input.customerId !== undefined) {
        const customer = await laundryDb.customers.get(input.customerId);
        if (!customer || customer.deletedAt !== null) {
          throw new Error("Select a valid customer.");
        }
        order.customerId = customer.id;
      }
      if (input.shippingFeeMinor !== undefined) {
        if (!Number.isFinite(input.shippingFeeMinor) || input.shippingFeeMinor < 0) {
          throw new Error("Shipping fee must be zero or greater.");
        }
        order.shippingFee = Math.round(input.shippingFeeMinor);
      }
      if (input.allowNegativeStock !== undefined) {
        order.allowNegativeStock = input.allowNegativeStock;
      }
      order.updatedAt = new Date().toISOString();
      await laundryDb.orders.put(order);

      const result = await recalculateOrderWithin(orderId);
      return result.order;
    },
  );

  await recordOrderEvent(orderId, "OrderUpdated", "Order details updated.");
  return updated;
}

export async function placeOrder(orderId: string): Promise<Order> {
  await assertPermission("orders.manage");
  const result = await laundryDb.transaction(
    "rw",
    [
      laundryDb.orders,
      laundryDb.orderLines,
      laundryDb.customers,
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
        throw new Error("Only draft orders can be placed.");
      }
      assertCurrency(order.currency);

      const customer = await laundryDb.customers.get(order.customerId);
      if (!customer || customer.deletedAt !== null) {
        throw new Error("The customer for this order is no longer available.");
      }

      const lines = (
        await laundryDb.orderLines.where("orderId").equals(orderId).toArray()
      ).filter((line) => line.deletedAt === null);
      if (lines.length === 0) {
        throw new Error("Add at least one line before placing the order.");
      }
      for (const line of lines) {
        assertLineShape(line);
      }

      const recalculated = await recalculateOrderWithin(orderId);
      const uniqueDiscountIds = Array.from(
        new Set(recalculated.appliedDiscounts.map((application) => application.discountId)),
      );
      const now = new Date().toISOString();
      for (const discountId of uniqueDiscountIds) {
        const discount = await laundryDb.discounts.get(discountId);
        if (!discount || discount.deletedAt !== null) {
          throw new Error("An applied discount is no longer available.");
        }
        if (discount.usageLimit !== null && discount.usedCount >= discount.usageLimit) {
          throw new Error(`${discount.code} has reached its usage limit.`);
        }
        await laundryDb.discounts.put({
          ...discount,
          usedCount: discount.usedCount + 1,
          updatedAt: now,
        });
      }

      const placed: Order = { ...recalculated.order, status: "Pending", updatedAt: now };
      await laundryDb.orders.put(placed);
      return placed;
    },
  );

  await recordOrderEvent(orderId, "OrderPlaced", "Order placed.");
  return result;
}

export async function confirmOrder(orderId: string): Promise<Order> {
  await assertPermission("orders.manage");
  const result = await laundryDb.transaction(
    "rw",
    [laundryDb.orders, laundryDb.orderLines, laundryDb.items, laundryDb.stockMovements, laundryDb.services],
    async () => {
      const order = await laundryDb.orders.get(orderId);
      if (!order || order.deletedAt !== null) {
        throw new Error("This order no longer exists.");
      }
      if (order.status !== "Pending") {
        throw new Error("Only pending orders can be confirmed.");
      }

      const now = new Date().toISOString();
      const lines = (
        await laundryDb.orderLines.where("orderId").equals(orderId).toArray()
      )
        .filter((line) => line.deletedAt === null)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

      let addOnCount = 0;
      const serviceLines: OrderLine[] = [];
      for (const line of lines) {
        if (
          line.lineType === "Service" ||
          line.status === "Cancelled" ||
          line.status === "Claimed"
        ) {
          if (line.lineType === "Service" && line.status !== "Cancelled") {
            serviceLines.push(line);
          }
          continue;
        }
        await laundryDb.orderLines.put({
          ...line,
          status: "Claimed",
          updatedAt: now,
        });
        if (line.lineType === "Item") {
          await postItemSaleWithin(line, order, now);
        }
        addOnCount += 1;
      }

      let cumulativeMinutes = 0;
      let totalMinutes = 0;
      for (const line of serviceLines) {
        const service = line.serviceId ? await laundryDb.services.get(line.serviceId) : undefined;
        const minutes = (service?.estimatedMinutes ?? 0) * line.count;
        totalMinutes += minutes;
      }
      if (totalMinutes === 0) {
        for (const line of serviceLines) {
          await laundryDb.orderLines.put({
            ...line,
            estimatedMinutesSnapshot: 0,
            dueAt: order.dueAt ?? null,
            updatedAt: now,
          });
        }
      } else {
        for (const line of serviceLines) {
          const service = line.serviceId ? await laundryDb.services.get(line.serviceId) : undefined;
          const minutes = (service?.estimatedMinutes ?? 0) * line.count;
          cumulativeMinutes += minutes;
          const lineDue = order.dueAt ?? new Date(new Date(now).getTime() + cumulativeMinutes * 60_000).toISOString();
          await laundryDb.orderLines.put({
            ...line,
            estimatedMinutesSnapshot: minutes,
            dueAt: lineDue,
            updatedAt: now,
          });
        }
      }

      const confirmed: Order = {
        ...order,
        status: "Confirmed",
        confirmedAt: now,
        dueAt:
          order.dueAt ??
          (totalMinutes > 0
            ? new Date(new Date(now).getTime() + totalMinutes * 60_000).toISOString()
            : null),
        estimatedMinutesTotal: totalMinutes,
        updatedAt: now,
      };
      await laundryDb.orders.put(confirmed);
      return { order: confirmed, addOnCount };
    },
  );

  await recordOrderEvent(orderId, "OrderConfirmed", "Order confirmed.");
  if (result.addOnCount > 0) {
    await recordOrderEvent(
      orderId,
      "LineStatusChanged",
      `${result.addOnCount} add-on line(s) claimed.`,
    );
  }
  try {
    const { ensureGarmentsForOrder } = await import("../../garments/services/garmentService");
    await ensureGarmentsForOrder(orderId);
  } catch (cause) {
    console.warn("Failed to generate garments", cause);
  }
  return result.order;
}

export async function setOrderDueDate(orderId: string, dueAt: string | null): Promise<Order> {
  await assertPermission("orders.manage");
  const updated = await laundryDb.transaction("rw", laundryDb.orders, laundryDb.orderLines, async () => {
    const order = await laundryDb.orders.get(orderId);
    if (!order || order.deletedAt !== null) throw new Error("This order no longer exists.");
    if (order.status !== "Draft" && order.status !== "Confirmed") {
      throw new Error("Only draft or confirmed orders can change their due date.");
    }
    const now = new Date().toISOString();
    let nextDue = dueAt;
    if (nextDue === null && order.confirmedAt && (order.estimatedMinutesTotal ?? 0) > 0) {
      nextDue = new Date(
        new Date(order.confirmedAt).getTime() + (order.estimatedMinutesTotal ?? 0) * 60_000,
      ).toISOString();
    }
    const lines = await laundryDb.orderLines.where("orderId").equals(orderId).toArray();
    for (const line of lines) {
      if (line.deletedAt !== null || line.status === "Cancelled") continue;
      await laundryDb.orderLines.put({
        ...line,
        dueAt: nextDue,
        updatedAt: now,
      });
    }
    const next: Order = { ...order, dueAt: nextDue, updatedAt: now };
    await laundryDb.orders.put(next);
    return next;
  });
  await recordOrderEvent(
    orderId,
    "OrderUpdated",
    updated.dueAt ? `Due date set to ${new Date(updated.dueAt).toLocaleString()}.` : "Due date cleared.",
  );
  return updated;
}

export async function fulfillOrder(orderId: string): Promise<Order> {
  await assertPermission("orders.manage");
  const fulfilled = await laundryDb.transaction(
    "rw",
    [laundryDb.orders, laundryDb.orderLines, laundryDb.orderMachines],
    async () => {
      const order = await laundryDb.orders.get(orderId);
      if (!order || order.deletedAt !== null) {
        throw new Error("This order no longer exists.");
      }
      if (order.status !== "Confirmed") {
        throw new Error("Only confirmed orders can be fulfilled.");
      }

      const lines = (
        await laundryDb.orderLines.where("orderId").equals(orderId).toArray()
      ).filter((line) => line.deletedAt === null);
      if (lines.length === 0) {
        throw new Error("This order has no lines.");
      }
      const serviceLines = lines.filter(
        (line) => line.lineType === "Service" && line.status !== "Cancelled",
      );
      if (serviceLines.some((line) => line.status !== "Claimed")) {
        throw new Error("All service lines must be claimed before the order is fulfilled.");
      }

      const now = new Date().toISOString();
      const machines = await laundryDb.orderMachines.where("orderId").equals(orderId).toArray();
      for (const assignment of machines) {
        if (assignment.releasedAt === null) {
          await laundryDb.orderMachines.put({ ...assignment, releasedAt: now });
        }
      }
      const fulfilled: Order = {
        ...order,
        status: "Fulfilled",
        fulfilledAt: now,
        updatedAt: now,
      };
      await laundryDb.orders.put(fulfilled);
      return fulfilled;
    },
  );

  await recordOrderEvent(orderId, "OrderFulfilled", "Order fulfilled.");
  try {
    const { awardOrderPoints } = await import("../../loyalty/services/loyaltyService");
    await awardOrderPoints(orderId);
  } catch (cause) {
    console.warn("Failed to award loyalty points", cause);
  }
  return fulfilled;
}

export async function cancelOrder(
  orderId: string,
): Promise<{ order: Order; stockPosted: boolean; restoredCount: number }> {
  await assertPermission("orders.cancel");
  const result = await laundryDb.transaction(
    "rw",
    [
      laundryDb.orders,
      laundryDb.orderLines,
      laundryDb.appliedDiscounts,
      laundryDb.discounts,
      laundryDb.stockMovements,
      laundryDb.items,
      laundryDb.orderMachines,
    ],
    async () => {
      const order = await laundryDb.orders.get(orderId);
      if (!order || order.deletedAt !== null) {
        throw new Error("This order no longer exists.");
      }
      if (!CANCELLABLE_STATUSES.has(order.status)) {
        throw new Error(`${order.status} orders cannot be cancelled.`);
      }

      const now = new Date().toISOString();
      const lines = (
        await laundryDb.orderLines.where("orderId").equals(orderId).toArray()
      ).filter((line) => line.deletedAt === null);

      const reversal = await reverseStockForOrderWithin(orderId, "Order cancelled");
      const stockPosted = reversal.count > 0;

      const updatedLines: OrderLine[] = lines.map((line) =>
        line.status === "Cancelled" ? line : { ...line, status: "Cancelled", updatedAt: now },
      );
      await laundryDb.orderLines.bulkPut(updatedLines);

      const releaseUsage = order.status !== "Draft";
      const lineIds = new Set(lines.map((line) => line.id));
      const allApplied: AppliedDiscount[] = await laundryDb.appliedDiscounts.toArray();
      const applied = allApplied.filter(
        (application) =>
          application.orderId === orderId ||
          (application.orderLineId !== undefined && lineIds.has(application.orderLineId)),
      );

      if (releaseUsage) {
        const discountIds = Array.from(new Set(applied.map((application) => application.discountId)));
        for (const discountId of discountIds) {
          const discount = await laundryDb.discounts.get(discountId);
          if (!discount) continue;
          await laundryDb.discounts.put({
            ...discount,
            usedCount: Math.max(0, discount.usedCount - 1),
            updatedAt: now,
          });
        }
      }
      if (applied.length > 0) {
        await laundryDb.appliedDiscounts.bulkDelete(applied.map((application) => application.id));
      }

      const machines = await laundryDb.orderMachines.where("orderId").equals(orderId).toArray();
      for (const assignment of machines) {
        if (assignment.releasedAt === null) {
          await laundryDb.orderMachines.put({ ...assignment, releasedAt: now });
        }
      }

      const cancelled: Order = {
        ...order,
        status: "Cancelled",
        cancelledAt: now,
        updatedAt: now,
      };
      await laundryDb.orders.put(cancelled);
      return { order: cancelled, stockPosted, restoredCount: reversal.count };
    },
  );

  await recordOrderEvent(
    orderId,
    "OrderCancelled",
    result.restoredCount > 0
      ? `Order cancelled. Restored ${result.restoredCount} stock movement(s).`
      : "Order cancelled.",
  );
  if (result.restoredCount > 0) {
    await recordOrderEvent(
      orderId,
      "StockRestored",
      `${result.restoredCount} stock movement(s) reversed on cancellation.`,
    );
  }
  return result;
}

export async function restoreStockForCancelledOrder(
  orderId: string,
  reason = "Cancellation correction",
): Promise<number> {
  await assertPermission("inventory.manage");
  const result = await laundryDb.transaction(
    "rw",
    [laundryDb.orders, laundryDb.items, laundryDb.stockMovements],
    async () => {
      const order = await laundryDb.orders.get(orderId);
      if (!order || order.deletedAt !== null) throw new Error("This order no longer exists.");
      if (order.status !== "Cancelled") throw new Error("Only cancelled orders can restore stock.");
      return reverseStockForOrderWithin(orderId, reason);
    },
  );
  if (result.count > 0) {
    await recordOrderEvent(
      orderId,
      "StockRestored",
      `${result.count} stock movement(s) restored (${reason}).`,
    );
  }
  return result.count;
}

export async function duplicateOrder(
  orderId: string,
  mode: "Reorder" | "Duplicate" = "Reorder",
): Promise<Order> {
  await assertPermission("orders.manage");
  const source = await laundryDb.orders.get(orderId);
  if (!source || source.deletedAt !== null) throw new Error("This order no longer exists.");
  const customer = await laundryDb.customers.get(source.customerId);
  if (!customer || customer.deletedAt !== null) throw new Error("The customer is no longer available.");
  const lines = (
    await laundryDb.orderLines.where("orderId").equals(orderId).toArray()
  )
    .filter((line) => line.deletedAt === null && line.status !== "Cancelled")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (lines.length === 0) throw new Error("This order has no lines to copy.");
  const settings = await getSettings();
  const now = new Date().toISOString();
  const newOrderId = newId(ID_PREFIX.order);

  const created = await laundryDb.transaction(
    "rw",
    [
      laundryDb.orders,
      laundryDb.orderLines,
      laundryDb.orderLineConsumables,
      laundryDb.services,
      laundryDb.items,
      laundryDb.serviceConsumables,
      laundryDb.tags,
      laundryDb.orderTags,
      laundryDb.orderNotes,
      laundryDb.appliedDiscounts,
      laundryDb.discounts,
      laundryDb.discountServices,
      laundryDb.discountItems,
    ],
    async () => {
      const order: Order = {
        id: newOrderId,
        orderNumber: await generateOrderNumber(),
        customerId: source.customerId,
        status: "Draft",
        currency: source.currency,
        subtotal: 0,
        discountTotal: 0,
        taxTotal: 0,
        shippingFee: source.shippingFee,
        total: 0,
        allowNegativeStock: source.allowNegativeStock,
        dueAt: null,
        estimatedMinutesTotal: null,
        trackingToken: trackingToken(),
        sourceOrderId: source.id,
        loyaltyAwardedAt: null,
        suppressedAutoDiscountIds: [],
        confirmedAt: null,
        fulfilledAt: null,
        cancelledAt: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await laundryDb.orders.add(order);

      for (const line of lines) {
        const newLineId = newId(ID_PREFIX.line);
        let unitPrice = line.unitPriceSnapshot;
        let description = line.description;
        let unitCost = line.unitCostSnapshot ?? 0;
        let taxRate = line.taxRate;
        let consumables: { itemId: string; quantity: number }[] | null = null;

        if (mode === "Reorder") {
          taxRate = settings.defaultTaxRate;
          if (line.lineType === "Service" && line.serviceId) {
            const service = await laundryDb.services.get(line.serviceId);
            if (service && service.deletedAt === null && service.isActive) {
              unitPrice = service.value;
              description = service.name;
              const recipe = await laundryDb.serviceConsumables
                .where("serviceId")
                .equals(service.id)
                .toArray();
              consumables = recipe.map((row) => ({ itemId: row.itemId, quantity: row.quantity }));
              let cost = service.cost ?? 0;
              for (const row of recipe) {
                const item = await laundryDb.items.get(row.itemId);
                cost += row.quantity * (item?.cost ?? 0);
              }
              unitCost = cost;
            }
          } else if (line.lineType === "Item" && line.itemId) {
            const item = await laundryDb.items.get(line.itemId);
            if (item && item.deletedAt === null && item.isActive) {
              unitPrice = item.value;
              description = item.name;
              unitCost = item.cost ?? 0;
            }
          }
        }
        await laundryDb.orderLines.add({
          ...line,
          id: newLineId,
          orderId: newOrderId,
          unitPriceSnapshot: unitPrice,
          description,
          unitCostSnapshot: unitCost,
          taxRate,
          discountAmount: 0,
          taxAmount: 0,
          lineTotal: 0,
          status: "Received",
          consumptionPostedAt: null,
          consumablesSnapshotAt: null,
          estimatedMinutesSnapshot: null,
          startedAt: null,
          readyAt: null,
          claimedAt: null,
          dueAt: null,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        } as OrderLine);

        if (line.lineType === "Service") {
          if (consumables === null) {
            const rows = await laundryDb.orderLineConsumables
              .where("orderLineId")
              .equals(line.id)
              .toArray();
            consumables = rows.map((row) => ({ itemId: row.itemId, quantity: row.quantity }));
          }
          if (consumables.length > 0) {
            await laundryDb.orderLineConsumables.bulkPut(
              consumables.map((row) => ({
                id: newId(ID_PREFIX.lineConsumable),
                orderLineId: newLineId,
                itemId: row.itemId,
                quantity: row.quantity,
                createdAt: now,
                updatedAt: now,
              })),
            );
            await laundryDb.orderLines.put({
              ...(await laundryDb.orderLines.get(newLineId)) as OrderLine,
              consumablesSnapshotAt: now,
            });
          }
        }
      }

      const tags = await laundryDb.orderTags.where("orderId").equals(orderId).toArray();
      if (tags.length > 0) {
        await laundryDb.orderTags.bulkPut(
          tags.map((tag) => ({
            id: newId(ID_PREFIX.orderTag),
            orderId: newOrderId,
            tagId: tag.tagId,
            createdAt: now,
          })),
        );
      }
      if (mode === "Duplicate") {
        const notes = await laundryDb.orderNotes.where("orderId").equals(orderId).toArray();
        if (notes.length > 0) {
          await laundryDb.orderNotes.bulkPut(
            notes.map((note) => ({
              id: newId(ID_PREFIX.orderNote),
              orderId: newOrderId,
              body: note.body,
              createdAt: now,
              updatedAt: now,
            })),
          );
        }
      }
      await recalculateOrderWithin(newOrderId);
      return (await laundryDb.orders.get(newOrderId)) as Order;
    },
  );

  await recordOrderEvent(
    newOrderId,
    "OrderCreated",
    `${mode === "Reorder" ? "Reordered" : "Duplicated"} from ${source.orderNumber}.`,
  );
  await recordOrderEvent(newOrderId, "OrderDuplicated", `${mode} created from ${source.orderNumber}.`);
  return created;
}

export async function reopenOrder(orderId: string): Promise<Order> {
  await assertPermission("orders.reopen");
  await laundryDb.transaction(
    "rw",
    [laundryDb.orders, laundryDb.orderLines, laundryDb.payments, laundryDb.refunds, laundryDb.garments],
    async () => {
      const order = await laundryDb.orders.get(orderId);
      if (!order || order.deletedAt !== null) throw new Error("This order no longer exists.");
      if (order.status !== "Cancelled") throw new Error("Only cancelled orders can be reopened.");
      const payments = await laundryDb.payments.where("orderId").equals(orderId).toArray();
      if (
        payments.some((payment) =>
          ["Paid", "Authorized", "Pending", "PartiallyRefunded", "Refunded"].includes(payment.status),
        )
      ) {
        throw new Error("Void or refund payments before reopening this order.");
      }
      const refunds = await laundryDb.refunds.where("orderId").equals(orderId).toArray();
      if (refunds.some((refund) => refund.status !== "Rejected")) {
        throw new Error("Resolve refunds before reopening this order.");
      }
      const now = new Date().toISOString();
      const lines = await laundryDb.orderLines.where("orderId").equals(orderId).toArray();
      for (const line of lines) {
        if (line.deletedAt !== null) continue;
        await laundryDb.orderLines.put({
          ...line,
          status: "Received",
          consumptionPostedAt: null,
          startedAt: null,
          readyAt: null,
          claimedAt: null,
          dueAt: null,
          updatedAt: now,
        });
      }
      const garments = await laundryDb.garments.where("orderId").equals(orderId).toArray();
      for (const garment of garments) {
        if (garment.deletedAt === null) {
          await laundryDb.garments.put({ ...garment, status: "Received", updatedAt: now });
        }
      }
      const next: Order = {
        ...order,
        status: "Draft",
        cancelledAt: null,
        confirmedAt: null,
        fulfilledAt: null,
        dueAt: null,
        estimatedMinutesTotal: null,
        updatedAt: now,
      };
      await laundryDb.orders.put(next);
      return next;
    },
  );
  await recalculateOrderWithin(orderId);
  await recordOrderEvent(orderId, "OrderReopened", "Order reopened as draft.");
  return (await laundryDb.orders.get(orderId)) as Order;
}

export async function deleteOrder(orderId: string): Promise<void> {
  await assertPermission("orders.manage");
  await laundryDb.transaction("rw", laundryDb.orders, async () => {
    const order = await laundryDb.orders.get(orderId);
    if (!order || order.deletedAt !== null) {
      throw new Error("This order no longer exists.");
    }
    if (order.status !== "Draft" && order.status !== "Cancelled") {
      throw new Error("Only draft or cancelled orders can be deleted.");
    }
    const now = new Date().toISOString();
    await laundryDb.orders.put({ ...order, deletedAt: now, updatedAt: now });
  });
  await recordOrderEvent(orderId, "OrderUpdated", "Order deleted.");
}
