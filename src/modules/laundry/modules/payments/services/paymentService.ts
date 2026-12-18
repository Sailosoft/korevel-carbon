import { laundryDb } from "../../../db/database";
import type {
  Customer,
  Payment,
  PaymentMethod,
  PaymentStatus,
  Refund,
} from "../../../db/types";
import { newId, ID_PREFIX } from "../../../lib/ids";
import { assertCurrency } from "../../../lib/validation";
import { formatMoney } from "../../../lib/money";
import { computeFinancials } from "../../../lib/totals";
import { assertPermission, resolveActor } from "../../auth/services/actor";
import { recordActivity } from "../../audit/services/activityService";
import { getSettings } from "../../settings/services/settingsService";
import { recordOrderEvent } from "../../orders/services/orderEventService";
import type { PaymentInput, RefundInput } from "../types";

const PAYABLE_STATUSES = new Set(["Pending", "Confirmed", "Fulfilled"]);

function normalizeMethod(method: PaymentMethod): PaymentMethod {
  return method;
}

async function updateCustomer(
  customerId: string,
  changes: { loyaltyPoints?: number; creditBalance?: number },
): Promise<Customer | null> {
  const customer = await laundryDb.customers.get(customerId);
  if (!customer) return null;
  const next: Customer = {
    ...customer,
    loyaltyPoints: changes.loyaltyPoints ?? customer.loyaltyPoints ?? 0,
    creditBalance: changes.creditBalance ?? customer.creditBalance ?? 0,
    updatedAt: new Date().toISOString(),
  };
  await laundryDb.customers.put(next);
  return next;
}

async function recordLoyaltyLedger(input: {
  customerId: string;
  type: "Earn" | "Redeem" | "Adjust" | "Reverse";
  points: number;
  orderId?: string | null;
  paymentId?: string | null;
  note: string;
}): Promise<void> {
  const actor = await resolveActor();
  await laundryDb.loyaltyTransactions.add({
    id: newId(ID_PREFIX.loyalty),
    customerId: input.customerId,
    type: input.type,
    points: input.points,
    orderId: input.orderId ?? null,
    paymentId: input.paymentId ?? null,
    note: input.note,
    actorId: actor.id,
    actorName: actor.name,
    createdAt: new Date().toISOString(),
  });
}

async function consumeStoreCreditWithin(
  customerId: string,
  amountMinor: number,
  now: Date,
): Promise<{ customerPackageId: string; amountMinor: number }[]> {
  const customer = await laundryDb.customers.get(customerId);
  if (!customer) throw new Error("The customer for this order no longer exists.");
  const packages = (
    await laundryDb.customerPackages.where("customerId").equals(customerId).toArray()
  )
    .filter(
      (pkg) =>
        pkg.status === "Active" &&
        pkg.remainingCreditMinor > 0 &&
        (pkg.expiresAt === null || new Date(pkg.expiresAt).getTime() > now.getTime()),
    )
    .sort((a, b) => a.purchasedAt.localeCompare(b.purchasedAt));
  const available = packages.reduce((sum, pkg) => sum + pkg.remainingCreditMinor, 0);
  if (amountMinor > available) {
    throw new Error(`Only ${formatMoney(available)} store credit is available.`);
  }
  let remaining = amountMinor;
  const allocations: { customerPackageId: string; amountMinor: number }[] = [];
  for (const pkg of packages) {
    if (remaining <= 0) break;
    const used = Math.min(remaining, pkg.remainingCreditMinor);
    const nextRemaining = pkg.remainingCreditMinor - used;
    allocations.push({ customerPackageId: pkg.id, amountMinor: used });
    await laundryDb.customerPackages.put({
      ...pkg,
      remainingCreditMinor: nextRemaining,
      status: nextRemaining === 0 ? "Exhausted" : "Active",
      updatedAt: now.toISOString(),
    });
    remaining -= used;
  }
  await updateCustomer(customerId, {
    creditBalance: Math.max(0, (customer.creditBalance ?? 0) - amountMinor),
  });
  return allocations;
}

async function restoreStoreCreditWithin(
  customerId: string,
  allocations: { customerPackageId: string; amountMinor: number }[],
  ratio: number,
  now = new Date(),
): Promise<number> {
  let restored = 0;
  for (const allocation of allocations) {
    const pkg = await laundryDb.customerPackages.get(allocation.customerPackageId);
    if (!pkg) continue;
    if (pkg.status === "Expired" || pkg.status === "Voided") continue;
    if (pkg.expiresAt !== null && new Date(pkg.expiresAt).getTime() <= now.getTime()) continue;
    const restoreAmount = Math.min(
      pkg.originalCreditMinor - pkg.remainingCreditMinor,
      Math.round(allocation.amountMinor * ratio),
    );
    if (restoreAmount <= 0) continue;
    const nextRemaining = pkg.remainingCreditMinor + restoreAmount;
    await laundryDb.customerPackages.put({
      ...pkg,
      remainingCreditMinor: Math.min(pkg.originalCreditMinor, nextRemaining),
      status: "Active",
      updatedAt: now.toISOString(),
    });
    restored += restoreAmount;
  }
  if (restored > 0) {
    const customer = await laundryDb.customers.get(customerId);
    if (customer) {
      await updateCustomer(customerId, {
        creditBalance: (customer.creditBalance ?? 0) + restored,
      });
    }
  }
  return restored;
}

export async function recordPayment(input: PaymentInput): Promise<Payment> {
  await assertPermission("payments.collect");
  if (!Number.isFinite(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error("Payment amount must be greater than zero.");
  }

  const payment = await laundryDb.transaction(
    "rw",
    [
      laundryDb.orders,
      laundryDb.payments,
      laundryDb.refunds,
      laundryDb.customers,
      laundryDb.customerPackages,
      laundryDb.loyaltyTransactions,
    ],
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
      const financials = computeFinancials(outstandingInput(order), payments, refunds);
      const promised = financials.authorizedTotal + financials.pendingTotal;
      const availableToCover = Math.max(0, financials.outstanding - promised);
      const now = new Date();
      const nowIso = now.toISOString();

      const method = normalizeMethod(input.method);
      const requestedStatus = input.status ?? "Paid";
      if (requestedStatus !== "Paid" && method === "Cash") {
        throw new Error("Cash payments must be collected immediately.");
      }
      if ((method === "StoreCredit" || method === "Loyalty") && requestedStatus !== "Paid") {
        throw new Error("Store credit and loyalty payments are collected immediately.");
      }

      let amountMinor = Math.round(input.amountMinor);
      let redeemedPoints: number | null = null;
      let creditAllocations: { customerPackageId: string; amountMinor: number }[] | null = null;

      if (method === "Loyalty") {
        const settings = await getSettings();
        if (!settings.loyalty.enabled) throw new Error("Loyalty redemption is disabled.");
        const points = Math.round(input.pointsToRedeem ?? 0);
        if (!Number.isInteger(points) || points <= 0) {
          throw new Error("Enter a positive number of points to redeem.");
        }
        if (points < settings.loyalty.minRedeemPoints) {
          throw new Error(`Redeem at least ${settings.loyalty.minRedeemPoints} points.`);
        }
        amountMinor = points * settings.loyalty.pointValueMinor;
        const customer = await laundryDb.customers.get(order.customerId);
        if (!customer) throw new Error("The customer for this order no longer exists.");
        if ((customer.loyaltyPoints ?? 0) < points) {
          throw new Error("The customer does not have enough loyalty points.");
        }
        redeemedPoints = points;
      }

      if (amountMinor > availableToCover) {
        throw new Error(
          `Payment exceeds the available balance (${formatMoney(availableToCover)}).`,
        );
      }

      if (method === "StoreCredit") {
        creditAllocations = await consumeStoreCreditWithin(order.customerId, amountMinor, now);
      }

      if (method === "Loyalty" && redeemedPoints !== null) {
        const customer = await laundryDb.customers.get(order.customerId);
        if (!customer) throw new Error("The customer for this order no longer exists.");
        await updateCustomer(order.customerId, {
          loyaltyPoints: Math.max(0, (customer.loyaltyPoints ?? 0) - redeemedPoints),
        });
        await recordLoyaltyLedger({
          customerId: order.customerId,
          type: "Redeem",
          points: -redeemedPoints,
          orderId: order.id,
          paymentId: null,
          note: "Redeemed on payment",
        });
      }

      let tenderedAmount: number | null = null;
      let changeAmount: number | null = null;
      if (method === "Cash" && requestedStatus === "Paid") {
        tenderedAmount =
          input.tenderedAmountMinor === undefined
            ? amountMinor
            : Math.round(input.tenderedAmountMinor);
        if (!Number.isFinite(tenderedAmount) || tenderedAmount < amountMinor) {
          throw new Error("Cash tendered must be at least the payment amount.");
        }
        changeAmount = tenderedAmount - amountMinor;
      }

      const nextPayment: Payment = {
        id: newId(ID_PREFIX.payment),
        orderId: order.id,
        method,
        amount: amountMinor,
        currency: order.currency,
        status: requestedStatus,
        transactionReference:
          input.transactionReference.trim() === "" ? null : input.transactionReference.trim(),
        paidAt: requestedStatus === "Paid" ? nowIso : null,
        isDeposit: Boolean(input.isDeposit) || amountMinor < financials.outstanding,
        tenderedAmount,
        changeAmount,
        voidedAt: null,
        voidReason: null,
        redeemedPoints,
        creditAllocations,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await laundryDb.payments.add(nextPayment);

      if (method === "Loyalty" && redeemedPoints !== null) {
        const ledger = await laundryDb.loyaltyTransactions
          .where("orderId")
          .equals(order.id)
          .toArray();
        const latest = ledger
          .filter((entry) => entry.type === "Redeem" && entry.paymentId === null)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
        if (latest) {
          await laundryDb.loyaltyTransactions.put({ ...latest, paymentId: nextPayment.id });
        }
      }

      await laundryDb.orders.put({ ...order, updatedAt: nowIso });
      return nextPayment;
    },
  );

  await recordOrderEvent(
    payment.orderId,
    "PaymentCollected",
    `${payment.status === "Paid" ? "Payment collected" : `Payment ${payment.status.toLowerCase()}`}: ${formatMoney(payment.amount)} (${payment.method})${payment.isDeposit ? " · deposit" : ""}.`,
  );
  await recordActivity({
    module: "Payments",
    entityType: "payment",
    entityId: payment.id,
    action: "Created",
    summary: `${payment.method} ${payment.status} ${formatMoney(payment.amount)}.`,
  });
  return payment;
}

function outstandingInput(order: { total: number }): { total: number } {
  return order;
}

export async function capturePayment(paymentId: string): Promise<Payment> {
  await assertPermission("payments.collect");
  const captured = await laundryDb.transaction(
    "rw",
    [laundryDb.payments, laundryDb.refunds, laundryDb.orders],
    async () => {
      const payment = await laundryDb.payments.get(paymentId);
      if (!payment) throw new Error("This payment no longer exists.");
      if (payment.status !== "Authorized" && payment.status !== "Pending") {
        throw new Error("Only authorized or pending payments can be captured.");
      }
      const order = await laundryDb.orders.get(payment.orderId);
      if (!order || order.deletedAt !== null) throw new Error("This order no longer exists.");
      const [payments, refunds] = await Promise.all([
        laundryDb.payments.where("orderId").equals(order.id).toArray(),
        laundryDb.refunds.where("orderId").equals(order.id).toArray(),
      ]);
      const financials = computeFinancials(order, payments, refunds);
      if (payment.amount > financials.outstanding) {
        throw new Error("Capturing this payment would exceed the outstanding balance.");
      }
      const now = new Date().toISOString();
      const next: Payment = {
        ...payment,
        status: "Paid",
        paidAt: now,
        updatedAt: now,
      };
      await laundryDb.payments.put(next);
      await laundryDb.orders.put({ ...order, updatedAt: now });
      return next;
    },
  );
  await recordOrderEvent(
    captured.orderId,
    "PaymentCaptured",
    `Payment captured: ${formatMoney(captured.amount)} (${captured.method}).`,
  );
  await recordActivity({
    module: "Payments",
    entityType: "payment",
    entityId: captured.id,
    action: "Captured",
    summary: `Captured ${formatMoney(captured.amount)}.`,
  });
  return captured;
}

export async function voidPayment(paymentId: string, reason: string): Promise<Payment> {
  await assertPermission("payments.void");
  const trimmed = reason.trim();
  if (trimmed === "") throw new Error("Enter a reason for voiding the payment.");

  const voided = await laundryDb.transaction(
    "rw",
    [
      laundryDb.payments,
      laundryDb.refunds,
      laundryDb.orders,
      laundryDb.customers,
      laundryDb.customerPackages,
      laundryDb.loyaltyTransactions,
    ],
    async () => {
      const payment = await laundryDb.payments.get(paymentId);
      if (!payment) throw new Error("This payment no longer exists.");
      if (payment.status === "Voided" || payment.status === "Failed") {
        throw new Error("This payment is already void or failed.");
      }
      if (payment.status === "Refunded" || payment.status === "PartiallyRefunded") {
        throw new Error("Refunded payments cannot be voided.");
      }
      const refunds = await laundryDb.refunds.where("paymentId").equals(paymentId).toArray();
      if (refunds.some((refund) => refund.status === "Completed")) {
        throw new Error("Payments with completed refunds cannot be voided.");
      }
      if (refunds.some((refund) => refund.status === "Requested" || refund.status === "Approved")) {
        throw new Error("Reject or cancel open refund requests before voiding.");
      }
      const order = await laundryDb.orders.get(payment.orderId);
      if (!order) throw new Error("This order no longer exists.");

      const now = new Date();
      const nowIso = now.toISOString();
      if (payment.method === "StoreCredit" && payment.creditAllocations) {
        const restored = await restoreStoreCreditWithin(
          order.customerId,
          payment.creditAllocations,
          1,
          now,
        );
        if (restored > 0) {
          await recordActivity({
            module: "Payments",
            entityType: "payment",
            entityId: payment.id,
            action: "CreditRestored",
            summary: `Restored ${formatMoney(restored)} store credit on void.`,
          });
        }
      }
      if (payment.method === "Loyalty" && (payment.redeemedPoints ?? 0) > 0) {
        const customer = await laundryDb.customers.get(order.customerId);
        if (customer) {
          await updateCustomer(order.customerId, {
            loyaltyPoints: (customer.loyaltyPoints ?? 0) + (payment.redeemedPoints ?? 0),
          });
          await recordLoyaltyLedger({
            customerId: order.customerId,
            type: "Reverse",
            points: payment.redeemedPoints ?? 0,
            orderId: order.id,
            paymentId: payment.id,
            note: "Restored on payment void",
          });
        }
      }

      const next: Payment = {
        ...payment,
        status: "Voided",
        voidedAt: nowIso,
        voidReason: trimmed,
        updatedAt: nowIso,
      };
      await laundryDb.payments.put(next);
      await laundryDb.orders.put({ ...order, updatedAt: nowIso });
      return next;
    },
  );
  await recordOrderEvent(
    voided.orderId,
    "PaymentVoided",
    `Payment voided: ${formatMoney(voided.amount)} (${voided.method}). Reason: ${trimmed}.`,
  );
  await recordActivity({
    module: "Payments",
    entityType: "payment",
    entityId: voided.id,
    action: "Voided",
    summary: `Voided ${formatMoney(voided.amount)}: ${trimmed}`,
  });
  return voided;
}

async function paymentStatusFor(payment: Payment, refunds: Refund[]): Promise<PaymentStatus> {
  const refunded = refunds
    .filter((refund) => refund.paymentId === payment.id && refund.status === "Completed")
    .reduce((sum, refund) => sum + refund.amount, 0);
  if (refunded >= payment.amount) return "Refunded";
  if (refunded > 0) return "PartiallyRefunded";
  return "Paid";
}

export async function requestRefund(input: RefundInput): Promise<Refund> {
  await assertPermission("payments.refund.request");
  if (!Number.isFinite(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error("Refund amount must be greater than zero.");
  }
  const refund = await laundryDb.transaction(
    "rw",
    [laundryDb.payments, laundryDb.refunds, laundryDb.orders],
    async () => {
      const payment = await laundryDb.payments.get(input.paymentId);
      if (!payment) throw new Error("This payment no longer exists.");
      if (
        payment.status !== "Paid" &&
        payment.status !== "PartiallyRefunded" &&
        payment.status !== "Refunded"
      ) {
        throw new Error("Only captured payments can be refunded.");
      }
      const order = await laundryDb.orders.get(payment.orderId);
      if (!order || order.deletedAt !== null) throw new Error("This order no longer exists.");
      const paymentRefunds = await laundryDb.refunds
        .where("paymentId")
        .equals(payment.id)
        .toArray();
      const committed = paymentRefunds
        .filter((item) => item.status === "Completed" || item.status === "Requested" || item.status === "Approved")
        .reduce((sum, item) => sum + item.amount, 0);
      const remaining = payment.amount - committed;
      if (input.amountMinor > remaining) {
        throw new Error("Refund exceeds the payment's unrefunded balance.");
      }
      const actor = await resolveActor();
      const now = new Date().toISOString();
      const nextRefund: Refund = {
        id: newId(ID_PREFIX.refund),
        paymentId: payment.id,
        orderId: order.id,
        amount: Math.round(input.amountMinor),
        reason: input.reason.trim() === "" ? null : input.reason.trim(),
        status: "Requested",
        refundedAt: null,
        requestedByActorId: actor.id,
        requestedByName: actor.name,
        requestedAt: now,
        approvedByActorId: null,
        approvedByName: null,
        approvedAt: null,
        rejectedByActorId: null,
        rejectedByName: null,
        rejectedAt: null,
        rejectionReason: null,
        createdAt: now,
        updatedAt: now,
      };
      await laundryDb.refunds.add(nextRefund);
      await laundryDb.orders.put({ ...order, updatedAt: now });
      return nextRefund;
    },
  );
  await recordOrderEvent(
    refund.orderId,
    "RefundRequested",
    `Refund requested: ${formatMoney(refund.amount)}.`,
  );
  await recordActivity({
    module: "Payments",
    entityType: "refund",
    entityId: refund.id,
    action: "Requested",
    summary: `Refund requested ${formatMoney(refund.amount)}.`,
  });
  return refund;
}

export async function approveRefund(refundId: string): Promise<Refund> {
  await assertPermission("payments.refund.approve");
  const refund = await laundryDb.transaction("rw", laundryDb.refunds, async () => {
    const existing = await laundryDb.refunds.get(refundId);
    if (!existing) throw new Error("This refund no longer exists.");
    if (existing.status !== "Requested") throw new Error("Only requested refunds can be approved.");
    const actor = await resolveActor();
    const now = new Date().toISOString();
    const next: Refund = {
      ...existing,
      status: "Approved",
      approvedByActorId: actor.id,
      approvedByName: actor.name,
      approvedAt: now,
      updatedAt: now,
    };
    await laundryDb.refunds.put(next);
    return next;
  });
  await recordOrderEvent(
    refund.orderId,
    "RefundApproved",
    `Refund approved: ${formatMoney(refund.amount)}.`,
  );
  await recordActivity({
    module: "Payments",
    entityType: "refund",
    entityId: refund.id,
    action: "Approved",
    summary: `Refund approved ${formatMoney(refund.amount)}.`,
  });
  return refund;
}

export async function rejectRefund(refundId: string, reason: string): Promise<Refund> {
  await assertPermission("payments.refund.approve");
  const trimmed = reason.trim();
  if (trimmed === "") throw new Error("Enter a reason for rejecting the refund.");
  const refund = await laundryDb.transaction("rw", laundryDb.refunds, async () => {
    const existing = await laundryDb.refunds.get(refundId);
    if (!existing) throw new Error("This refund no longer exists.");
    if (existing.status !== "Requested" && existing.status !== "Approved") {
      throw new Error("Only open refund requests can be rejected.");
    }
    const actor = await resolveActor();
    const now = new Date().toISOString();
    const next: Refund = {
      ...existing,
      status: "Rejected",
      rejectedByActorId: actor.id,
      rejectedByName: actor.name,
      rejectedAt: now,
      rejectionReason: trimmed,
      updatedAt: now,
    };
    await laundryDb.refunds.put(next);
    return next;
  });
  await recordOrderEvent(
    refund.orderId,
    "RefundRejected",
    `Refund rejected: ${formatMoney(refund.amount)}. Reason: ${trimmed}.`,
  );
  await recordActivity({
    module: "Payments",
    entityType: "refund",
    entityId: refund.id,
    action: "Rejected",
    summary: `Refund rejected ${formatMoney(refund.amount)}: ${trimmed}`,
  });
  return refund;
}

export async function completeRefund(refundId: string): Promise<Refund> {
  await assertPermission("payments.refund.approve");
  const refund = await laundryDb.transaction(
    "rw",
    [
      laundryDb.refunds,
      laundryDb.payments,
      laundryDb.orders,
      laundryDb.customers,
      laundryDb.customerPackages,
      laundryDb.loyaltyTransactions,
    ],
    async () => {
      const existing = await laundryDb.refunds.get(refundId);
      if (!existing) throw new Error("This refund no longer exists.");
      if (existing.status !== "Approved") {
        throw new Error("Approve the refund before completing it.");
      }
      const payment = await laundryDb.payments.get(existing.paymentId);
      if (!payment) throw new Error("This payment no longer exists.");
      const order = await laundryDb.orders.get(existing.orderId);
      if (!order) throw new Error("This order no longer exists.");
      const now = new Date();
      const nowIso = now.toISOString();
      const nextRefund: Refund = {
        ...existing,
        status: "Completed",
        refundedAt: nowIso,
        updatedAt: nowIso,
      };
      await laundryDb.refunds.put(nextRefund);

      if (payment.method === "StoreCredit" && payment.creditAllocations && payment.amount > 0) {
        const ratio = Math.min(1, existing.amount / payment.amount);
        await restoreStoreCreditWithin(order.customerId, payment.creditAllocations, ratio, now);
      }
      if (payment.method === "Loyalty" && (payment.redeemedPoints ?? 0) > 0 && payment.amount > 0) {
        const restorePoints = Math.floor((payment.redeemedPoints ?? 0) * (existing.amount / payment.amount));
        if (restorePoints > 0) {
          const customer = await laundryDb.customers.get(order.customerId);
          if (customer) {
            await updateCustomer(order.customerId, {
              loyaltyPoints: (customer.loyaltyPoints ?? 0) + restorePoints,
            });
            await recordLoyaltyLedger({
              customerId: order.customerId,
              type: "Reverse",
              points: restorePoints,
              orderId: order.id,
              paymentId: payment.id,
              note: "Restored on refund",
            });
          }
        }
      }

      const paymentRefunds = await laundryDb.refunds
        .where("paymentId")
        .equals(payment.id)
        .toArray();
      const nextStatus = await paymentStatusFor(payment, paymentRefunds);
      await laundryDb.payments.put({ ...payment, status: nextStatus, updatedAt: nowIso });

      const [orderPayments, orderRefunds] = await Promise.all([
        laundryDb.payments.where("orderId").equals(order.id).toArray(),
        laundryDb.refunds.where("orderId").equals(order.id).toArray(),
      ]);
      const financials = computeFinancials(order, orderPayments, orderRefunds);
      const fullyRefunded =
        financials.paidTotal > 0 && financials.refundedTotal >= financials.paidTotal;
      if (fullyRefunded && (order.status === "Fulfilled" || order.status === "Confirmed")) {
        await laundryDb.orders.put({ ...order, status: "Refunded", updatedAt: nowIso });
      } else {
        await laundryDb.orders.put({ ...order, updatedAt: nowIso });
      }
      return nextRefund;
    },
  );
  await recordOrderEvent(
    refund.orderId,
    "RefundCompleted",
    `Refund issued: ${formatMoney(refund.amount)}.`,
  );
  await recordActivity({
    module: "Payments",
    entityType: "refund",
    entityId: refund.id,
    action: "Completed",
    summary: `Refund issued ${formatMoney(refund.amount)}.`,
  });
  return refund;
}

/** Back-compat wrapper: creates a refund request. */
export async function refundPayment(input: RefundInput): Promise<Refund> {
  return requestRefund(input);
}
