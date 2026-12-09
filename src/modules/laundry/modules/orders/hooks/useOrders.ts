import { useLiveQuery } from "dexie-react-hooks";
import { laundryDb } from "../../../db/database";
import type { AppliedDiscount, Order, OrderLineConsumable } from "../../../db/types";
import { computeFinancials } from "../../../lib/totals";
import type { OrderDetailBundle, OrderListRow } from "../types";

export function useOrders(): Order[] | undefined {
  return useLiveQuery(async () => {
    const orders = await laundryDb.orders.toArray();
    return orders
      .filter((order) => order.deletedAt === null)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, []);
}

export function useOrderListRows(): OrderListRow[] | undefined {
  return useLiveQuery(async () => {
    const [orders, customers, payments, refunds] = await Promise.all([
      laundryDb.orders.toArray(),
      laundryDb.customers.toArray(),
      laundryDb.payments.toArray(),
      laundryDb.refunds.toArray(),
    ]);
    const customersById = new Map(customers.map((customer) => [customer.id, customer]));

    return orders
      .filter((order) => order.deletedAt === null)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((order): OrderListRow => {
        const orderPayments = payments.filter((payment) => payment.orderId === order.id);
        const orderRefunds = refunds.filter((refund) => refund.orderId === order.id);
        const financials = computeFinancials(order, orderPayments, orderRefunds);
        return {
          order,
          customerName: customersById.get(order.customerId)?.name ?? "Unknown customer",
          paidTotal: financials.paidTotal,
          refundedTotal: financials.refundedTotal,
          outstanding: financials.outstanding,
        };
      });
  }, []);
}

export function useOrderLineConsumables(
  lineId: string | null,
): OrderLineConsumable[] | undefined {
  return useLiveQuery(async () => {
    if (!lineId) return [];
    return laundryDb.orderLineConsumables.where("orderLineId").equals(lineId).toArray();
  }, [lineId]);
}

export function useOrderDetail(
  orderId: string | null,
): OrderDetailBundle | null | undefined {
  return useLiveQuery(async () => {
    if (!orderId) return null;
    const order = await laundryDb.orders.get(orderId);
    if (!order || order.deletedAt !== null) return null;

    const [allLines, allApplied, discounts, payments, refunds, customer] = await Promise.all([
      laundryDb.orderLines.where("orderId").equals(order.id).toArray(),
      laundryDb.appliedDiscounts.toArray(),
      laundryDb.discounts.toArray(),
      laundryDb.payments.where("orderId").equals(order.id).toArray(),
      laundryDb.refunds.where("orderId").equals(order.id).toArray(),
      laundryDb.customers.get(order.customerId),
    ]);

    const lines = allLines
      .filter((line) => line.deletedAt === null)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const lineIds = new Set(lines.map((line) => line.id));
    const appliedDiscounts = allApplied.filter(
      (application: AppliedDiscount) =>
        application.orderId === order.id ||
        (application.orderLineId !== undefined && lineIds.has(application.orderLineId)),
    );

    return {
      order,
      customer: customer ?? null,
      lines,
      appliedDiscounts,
      discounts,
      payments: payments.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      refunds: refunds.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    };
  }, [orderId]);
}
