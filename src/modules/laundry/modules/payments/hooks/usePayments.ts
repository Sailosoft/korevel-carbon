import { useLiveQuery } from "dexie-react-hooks";
import { laundryDb } from "../../../db/database";
import type { Payment, Refund } from "../../../db/types";
import type { LedgerRow } from "../types";

export function useOrderPayments(orderId: string | null): Payment[] | undefined {
  return useLiveQuery(async () => {
    if (!orderId) return [];
    return laundryDb.payments.where("orderId").equals(orderId).toArray();
  }, [orderId]);
}

export function useOrderRefunds(orderId: string | null): Refund[] | undefined {
  return useLiveQuery(async () => {
    if (!orderId) return [];
    return laundryDb.refunds.where("orderId").equals(orderId).toArray();
  }, [orderId]);
}

export function usePaymentRefunds(paymentId: string | null): Refund[] | undefined {
  return useLiveQuery(async () => {
    if (!paymentId) return [];
    return laundryDb.refunds.where("paymentId").equals(paymentId).toArray();
  }, [paymentId]);
}

export function usePaymentLedger(): LedgerRow[] | undefined {
  return useLiveQuery(async () => {
    const [payments, refunds, orders, customers] = await Promise.all([
      laundryDb.payments.toArray(),
      laundryDb.refunds.toArray(),
      laundryDb.orders.toArray(),
      laundryDb.customers.toArray(),
    ]);
    const ordersById = new Map(orders.map((order) => [order.id, order]));
    const customersById = new Map(customers.map((customer) => [customer.id, customer]));

    return payments
      .filter((payment) => {
        const order = ordersById.get(payment.orderId);
        return order !== undefined && order.deletedAt === null;
      })
      .map((payment): LedgerRow => {
        const order = ordersById.get(payment.orderId);
        const customer = order ? customersById.get(order.customerId) : undefined;
        const paymentRefunds = refunds.filter((refund) => refund.paymentId === payment.id);
        return {
          payment,
          refunded: paymentRefunds
            .filter((refund) => refund.status === "Completed")
            .reduce((sum, refund) => sum + refund.amount, 0),
          refunds: paymentRefunds,
          orderNumber: order?.orderNumber ?? "—",
          customerName: customer?.name ?? "Unknown customer",
        };
      })
      .sort((a, b) => (b.payment.paidAt ?? "").localeCompare(a.payment.paidAt ?? ""));
  }, []);
}
