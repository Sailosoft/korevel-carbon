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
  suggestedQty: number;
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

export type TrendPeriod = "today" | "week" | "month";

export type DashboardTrend = {
  labels: string[];
  orders: number[];
  payments: number[];
  collected: number[];
};

const CAPTURED_STATUSES = new Set(["Paid", "PartiallyRefunded", "Refunded"]);

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

function bucketKey(date: Date, period: TrendPeriod): string {
  return period === "today" ? `${dayKey(date)}-${date.getHours()}` : dayKey(date);
}

export function computeTrend(
  orders: Order[],
  payments: Payment[],
  refunds: Refund[],
  period: TrendPeriod,
  now = new Date(),
): DashboardTrend {
  const labels: string[] = [];
  const keys: string[] = [];
  const today = startOfDay(now);

  if (period === "today") {
    const key = dayKey(today);
    for (let hour = 0; hour < 24; hour += 1) {
      keys.push(`${key}-${hour}`);
      labels.push(`${String(hour).padStart(2, "0")}:00`);
    }
  } else {
    const days = period === "week" ? 7 : 30;
    for (let offset = days - 1; offset >= 0; offset -= 1) {
      const date = addDays(today, -offset);
      keys.push(dayKey(date));
      labels.push(
        date.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          ...(period === "week" ? { weekday: "short" } : {}),
        }),
      );
    }
  }

  const indexByKey = new Map(keys.map((key, index) => [key, index]));
  const orderBuckets = new Array<number>(keys.length).fill(0);
  const paymentBuckets = new Array<number>(keys.length).fill(0);
  const collectedBuckets = new Array<number>(keys.length).fill(0);

  const activeOrders = orders.filter((order) => order.deletedAt === null);
  for (const order of activeOrders) {
    const index = indexByKey.get(bucketKey(new Date(order.createdAt), period));
    if (index !== undefined) orderBuckets[index] += 1;
  }

  for (const payment of payments) {
    if (payment.paidAt === null || !CAPTURED_STATUSES.has(payment.status)) continue;
    const index = indexByKey.get(bucketKey(new Date(payment.paidAt), period));
    if (index !== undefined) {
      paymentBuckets[index] += 1;
      collectedBuckets[index] += payment.amount;
    }
  }

  for (const refund of refunds) {
    if (refund.status !== "Completed" || refund.refundedAt === null) continue;
    const index = indexByKey.get(bucketKey(new Date(refund.refundedAt), period));
    if (index !== undefined) {
      collectedBuckets[index] -= refund.amount;
    }
  }

  return { labels, orders: orderBuckets, payments: paymentBuckets, collected: collectedBuckets };
}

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
    .filter(
      (payment) =>
        payment.paidAt !== null &&
        CAPTURED_STATUSES.has(payment.status) &&
        isToday(payment.paidAt, now),
    )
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
