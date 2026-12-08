import type { Item, Order, OrderStatus, Payment, Refund } from "../../../db/types";
import { computeFinancials } from "../../../lib/totals";
import { isToday } from "../../../lib/format";

export type DashboardOrderRow = {
  order: Order;
  customerName: string;
  outstanding: number;
};

export type DashboardLowStockRow = {
  item: Item;
  onHand: number;
  reserved: number;
  available: number;
};

export type DashboardData = {
  ordersToday: number;
  collectedToday: number;
  outstanding: number;
  lowStockCount: number;
  statusCounts: Record<OrderStatus, number>;
  recentOrders: DashboardOrderRow[];
  lowStockItems: DashboardLowStockRow[];
};

const OPEN_STATUSES = new Set(["Pending", "Confirmed", "Fulfilled"]);

export function emptyStatusCounts(): Record<OrderStatus, number> {
  return {
    Draft: 0,
    Pending: 0,
    Confirmed: 0,
    Fulfilled: 0,
    Cancelled: 0,
    Refunded: 0,
  };
}

export function computeStatusCounts(orders: Order[]): Record<OrderStatus, number> {
  const counts = emptyStatusCounts();
  for (const order of orders) {
    counts[order.status] += 1;
  }
  return counts;
}

export function computeOrdersToday(orders: Order[], now = new Date()): number {
  return orders.filter((order) => isToday(order.createdAt, now)).length;
}

export function computeCollectedToday(
  payments: Payment[],
  refunds: Refund[],
  now = new Date(),
): number {
  const collected = payments
    .filter((payment) => payment.paidAt !== null && isToday(payment.paidAt, now))
    .reduce((sum, payment) => sum + payment.amount, 0);
  const refunded = refunds
    .filter(
      (refund) =>
        refund.status === "Completed" && refund.refundedAt !== null && isToday(refund.refundedAt, now),
    )
    .reduce((sum, refund) => sum + refund.amount, 0);
  return collected - refunded;
}

export function computeOutstanding(
  orders: Order[],
  payments: Payment[],
  refunds: Refund[],
): number {
  let outstanding = 0;
  for (const order of orders) {
    if (!OPEN_STATUSES.has(order.status)) continue;
    const orderPayments = payments.filter((payment) => payment.orderId === order.id);
    const orderRefunds = refunds.filter((refund) => refund.orderId === order.id);
    outstanding += computeFinancials(order, orderPayments, orderRefunds).outstanding;
  }
  return outstanding;
}
