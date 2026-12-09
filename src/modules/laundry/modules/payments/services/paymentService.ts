import { laundryDb } from "../../../db/database";
import type { Payment, PaymentStatus, Refund } from "../../../db/types";
import { newId, ID_PREFIX } from "../../../lib/ids";
import { assertCurrency } from "../../../lib/validation";
import { formatMoney } from "../../../lib/money";
import { computeFinancials } from "../../../lib/totals";
import { recordOrderEvent } from "../../orders/services/orderEventService";
import type { PaymentInput, RefundInput } from "../types";

const PAYABLE_STATUSES = new Set(["Pending", "Confirmed", "Fulfilled"]);

export async function recordPayment(input: PaymentInput): Promise<Payment> {
  if (!Number.isFinite(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error("Payment amount must be greater than zero.");
  }

  const payment = await laundryDb.transaction(
    "rw",
    laundryDb.orders,
    laundryDb.payments,
    laundryDb.refunds,
    async () => {
      const order = await laundryDb.orders.get(input.orderId);
      if (!order || order.deletedAt !== null) {
        throw new Error("This order no longer exists.");
      }
      if (!PAYABLE_STATUSES.has(order.status)) {
        throw new Error(`Payments are not allowed on ${order.status.toLowerCase()} orders.`);
      }
      assertCurrency(order.currency);

      const [payments, refunds] = await Promise.all([
        laundryDb.payments.where("orderId").equals(order.id).toArray(),
        laundryDb.refunds.where("orderId").equals(order.id).toArray(),
      ]);
      const { outstanding } = computeFinancials(
        order,
        payments.filter((payment) => payment.status !== "Failed"),
        refunds,
      );
      if (input.amountMinor > outstanding) {
        throw new Error("Payment exceeds the outstanding balance.");
      }

      const now = new Date().toISOString();
      const payment: Payment = {
        id: newId(ID_PREFIX.payment),
        orderId: order.id,
        method: input.method,
        amount: Math.round(input.amountMinor),
        currency: order.currency,
        status: "Paid",
        transactionReference:
          input.transactionReference.trim() === "" ? null : input.transactionReference.trim(),
        paidAt: now,
        createdAt: now,
        updatedAt: now,
      };
      await laundryDb.payments.add(payment);
      await laundryDb.orders.put({ ...order, updatedAt: now });
      return payment;
    },
  );

  await recordOrderEvent(
    payment.orderId,
    "PaymentCollected",
    `Payment collected: ${formatMoney(payment.amount)} (${payment.method}).`,
  );
  return payment;
}

async function paymentStatusFor(
  payment: Payment,
  refunds: Refund[],
  pendingAmount: number,
): Promise<PaymentStatus> {
  const refunded = refunds
    .filter((refund) => refund.paymentId === payment.id && refund.status === "Completed")
    .reduce((sum, refund) => sum + refund.amount, 0);
  const total = refunded + pendingAmount;
  if (total >= payment.amount) return "Refunded";
  return total > 0 ? "PartiallyRefunded" : payment.status;
}

export async function refundPayment(input: RefundInput): Promise<Refund> {
  if (!Number.isFinite(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error("Refund amount must be greater than zero.");
  }

  const refund = await laundryDb.transaction(
    "rw",
    laundryDb.payments,
    laundryDb.refunds,
    laundryDb.orders,
    async () => {
      const payment = await laundryDb.payments.get(input.paymentId);
      if (!payment) {
        throw new Error("This payment no longer exists.");
      }
      if (payment.status === "Failed" || payment.status === "Pending") {
        throw new Error("Only collected payments can be refunded.");
      }
      const order = await laundryDb.orders.get(payment.orderId);
      if (!order || order.deletedAt !== null) {
        throw new Error("This order no longer exists.");
      }

      const paymentRefunds = await laundryDb.refunds
        .where("paymentId")
        .equals(payment.id)
        .toArray();
      const alreadyRefunded = paymentRefunds
        .filter((refund) => refund.status === "Completed")
        .reduce((sum, refund) => sum + refund.amount, 0);
      const remaining = payment.amount - alreadyRefunded;
      if (input.amountMinor > remaining) {
        throw new Error("Refund exceeds the payment's unrefunded balance.");
      }

      const now = new Date().toISOString();
      const nextRefund: Refund = {
        id: newId(ID_PREFIX.refund),
        paymentId: payment.id,
        orderId: order.id,
        amount: Math.round(input.amountMinor),
        reason: input.reason.trim() === "" ? null : input.reason.trim(),
        status: "Completed",
        refundedAt: now,
        createdAt: now,
        updatedAt: now,
      };
      await laundryDb.refunds.add(nextRefund);

      const nextStatus = await paymentStatusFor(payment, paymentRefunds, nextRefund.amount);
      await laundryDb.payments.put({ ...payment, status: nextStatus, updatedAt: now });

      const [orderPayments, orderRefunds] = await Promise.all([
        laundryDb.payments.where("orderId").equals(order.id).toArray(),
        laundryDb.refunds.where("orderId").equals(order.id).toArray(),
      ]);
      const financials = computeFinancials(order, orderPayments, orderRefunds);
      const fullyRefunded =
        financials.paidTotal > 0 && financials.refundedTotal >= financials.paidTotal;
      if (
        fullyRefunded &&
        (order.status === "Fulfilled" || order.status === "Confirmed")
      ) {
        await laundryDb.orders.put({ ...order, status: "Refunded", updatedAt: now });
      } else {
        await laundryDb.orders.put({ ...order, updatedAt: now });
      }

      return nextRefund;
    },
  );

  await recordOrderEvent(
    refund.orderId,
    "RefundIssued",
    `Refund issued: ${formatMoney(refund.amount)}.`,
  );
  return refund;
}
