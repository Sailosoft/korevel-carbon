import { useLiveQuery } from "dexie-react-hooks";
import { laundryDb } from "../../../db/database";
import { computeFinancials } from "../../../lib/totals";
import { buildStockRows, computeReservedMap } from "../../inventory/services/stockService";
import {
  computeCollectedToday,
  computeOrdersToday,
  computeOutstanding,
  computeStatusCounts,
  computeTrend,
  type DashboardData,
  type DashboardTrend,
  type TrendPeriod,
} from "../services/dashboardStats";

export function useDashboardData(): DashboardData | undefined {
  return useLiveQuery(async () => {
    const [orders, customers, payments, refunds, items, lines, consumables, lineConsumables] =
      await Promise.all([
        laundryDb.orders.toArray(),
        laundryDb.customers.toArray(),
        laundryDb.payments.toArray(),
        laundryDb.refunds.toArray(),
        laundryDb.items.toArray(),
        laundryDb.orderLines.toArray(),
        laundryDb.serviceConsumables.toArray(),
        laundryDb.orderLineConsumables.toArray(),
      ]);

    const activeOrders = orders
      .filter((order) => order.deletedAt === null)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const customersById = new Map(customers.map((customer) => [customer.id, customer]));
    const reserved = computeReservedMap({ orders, lines, consumables, lineConsumables });
    const stockRows = buildStockRows(
      items.filter((item) => item.deletedAt === null),
      reserved,
    );

    const recentOrders = activeOrders.slice(0, 5).map((order) => {
      const orderPayments = payments.filter((payment) => payment.orderId === order.id);
      const orderRefunds = refunds.filter((refund) => refund.orderId === order.id);
      return {
        order,
        customerName: customersById.get(order.customerId)?.name ?? "Unknown customer",
        outstanding: computeFinancials(order, orderPayments, orderRefunds).outstanding,
      };
    });

    const lowStockItems = stockRows
      .filter((row) => row.low)
      .map((row) => ({
        item: row.item,
        onHand: row.onHand,
        reserved: row.reserved,
        available: row.available,
        suggestedQty: row.suggestedQty ?? 0,
      }))
      .sort((a, b) => a.item.name.localeCompare(b.item.name));

    return {
      ordersToday: computeOrdersToday(activeOrders),
      collectedToday: computeCollectedToday(payments, refunds),
      outstanding: computeOutstanding(activeOrders, payments, refunds),
      lowStockCount: lowStockItems.length,
      statusCounts: computeStatusCounts(activeOrders),
      recentOrders,
      lowStockItems,
    };
  }, []);
}

export function useDashboardTrend(period: TrendPeriod): DashboardTrend | undefined {
  return useLiveQuery(async () => {
    const [orders, payments, refunds] = await Promise.all([
      laundryDb.orders.toArray(),
      laundryDb.payments.toArray(),
      laundryDb.refunds.toArray(),
    ]);
    return computeTrend(orders, payments, refunds, period);
  }, [period]);
}
