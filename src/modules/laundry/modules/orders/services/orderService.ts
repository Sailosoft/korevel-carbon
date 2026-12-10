import { laundryDb } from "../../../db/database";
import type { AppliedDiscount, Order, OrderLine } from "../../../db/types";
import { ID_PREFIX, newId } from "../../../lib/ids";
import { CURRENCY } from "../../../lib/money";
import { assertCurrency } from "../../../lib/validation";
import { postItemSaleWithin } from "../../inventory/services/stockService";
import type { OrderHeaderInput } from "../types";
import { generateOrderNumber } from "./orderNumber";
import { recordOrderEvent } from "./orderEventService";
import { recalculateOrderWithin } from "./orderTotalsService";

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
  const result = await laundryDb.transaction(
    "rw",
    [laundryDb.orders, laundryDb.orderLines, laundryDb.items, laundryDb.stockMovements],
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
      ).filter((line) => line.deletedAt === null);

      let addOnCount = 0;
      for (const line of lines) {
        if (
          line.lineType === "Service" ||
          line.status === "Cancelled" ||
          line.status === "Claimed"
        ) {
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

      const confirmed: Order = {
        ...order,
        status: "Confirmed",
        confirmedAt: now,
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
  return result.order;
}

export async function fulfillOrder(orderId: string): Promise<Order> {
  const fulfilled = await laundryDb.transaction("rw", laundryDb.orders, laundryDb.orderLines, async () => {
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
    const fulfilled: Order = {
      ...order,
      status: "Fulfilled",
      fulfilledAt: now,
      updatedAt: now,
    };
    await laundryDb.orders.put(fulfilled);
    return fulfilled;
  });

  await recordOrderEvent(orderId, "OrderFulfilled", "Order fulfilled.");
  return fulfilled;
}

export async function cancelOrder(
  orderId: string,
): Promise<{ order: Order; stockPosted: boolean }> {
  const result = await laundryDb.transaction(
    "rw",
    [
      laundryDb.orders,
      laundryDb.orderLines,
      laundryDb.appliedDiscounts,
      laundryDb.discounts,
      laundryDb.stockMovements,
    ],
    async () => {
      const order = await laundryDb.orders.get(orderId);
      if (!order || order.deletedAt !== null) {
        throw new Error("This order no longer exists.");
      }
      if (!CANCELLABLE_STATUSES.has(order.status)) {
        throw new Error(`${order.status} orders cannot be cancelled.`);
      }

      const previousStatus = order.status;
      const now = new Date().toISOString();
      const lines = (
        await laundryDb.orderLines.where("orderId").equals(orderId).toArray()
      ).filter((line) => line.deletedAt === null);

      const updatedLines: OrderLine[] = lines.map((line) =>
        line.status === "Claimed" || line.status === "Cancelled"
          ? line
          : { ...line, status: "Cancelled", updatedAt: now },
      );
      await laundryDb.orderLines.bulkPut(updatedLines);

      const lineIds = new Set(lines.map((line) => line.id));
      const allApplied: AppliedDiscount[] = await laundryDb.appliedDiscounts.toArray();
      const applied = allApplied.filter(
        (application) =>
          application.orderId === orderId ||
          (application.orderLineId !== undefined && lineIds.has(application.orderLineId)),
      );

      const movementCount = await laundryDb.stockMovements.where("orderId").equals(orderId).count();
      const stockPosted = movementCount > 0;

      if (!stockPosted) {
        if (previousStatus !== "Draft") {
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
      }

      const cancelled: Order = {
        ...order,
        status: "Cancelled",
        cancelledAt: now,
        updatedAt: now,
      };
      await laundryDb.orders.put(cancelled);
      return { order: cancelled, stockPosted };
    },
  );

  await recordOrderEvent(
    orderId,
    "OrderCancelled",
    result.stockPosted
      ? "Order cancelled. Stock was already posted."
      : "Order cancelled.",
  );
  return result;
}

export async function deleteOrder(orderId: string): Promise<void> {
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
