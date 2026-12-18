import { laundryDb } from "../../../db/database";
import type {
  CustomerPackage,
  CustomerSubscription,
  LoyaltyTransaction,
  PaymentMethod,
  PrepaidPackage,
  SubscriptionBilling,
  SubscriptionPlan,
} from "../../../db/types";
import { ID_PREFIX, newId } from "../../../lib/ids";
import { normalizeCode, requiredText } from "../../../lib/validation";
import { assertPermission, resolveActor } from "../../auth/services/actor";
import { recordActivity } from "../../audit/services/activityService";
import { getSettings } from "../../settings/services/settingsService";
import { recordOrderEvent } from "../../orders/services/orderEventService";

export async function awardOrderPoints(orderId: string): Promise<number> {
  const settings = await getSettings();
  if (!settings.loyalty.enabled) return 0;
  const order = await laundryDb.orders.get(orderId);
  if (!order || order.deletedAt !== null) return 0;
  if (order.loyaltyAwardedAt) return 0;
  const eligible = Math.max(0, order.subtotal - order.discountTotal);
  const points = Math.floor(eligible / settings.loyalty.earnMinorPerPoint);
  const now = new Date().toISOString();
  await laundryDb.transaction("rw", laundryDb.orders, laundryDb.customers, laundryDb.loyaltyTransactions, async () => {
    const fresh = await laundryDb.orders.get(orderId);
    if (!fresh || fresh.loyaltyAwardedAt) return;
    await laundryDb.orders.put({ ...fresh, loyaltyAwardedAt: now, updatedAt: now });
    if (points <= 0) return;
    const customer = await laundryDb.customers.get(fresh.customerId);
    if (!customer) return;
    await laundryDb.customers.put({
      ...customer,
      loyaltyPoints: (customer.loyaltyPoints ?? 0) + points,
      updatedAt: now,
    });
    const actor = await resolveActor();
    await laundryDb.loyaltyTransactions.add({
      id: newId(ID_PREFIX.loyalty),
      customerId: customer.id,
      type: "Earn",
      points,
      orderId: fresh.id,
      paymentId: null,
      note: `Earned on ${fresh.orderNumber}`,
      actorId: actor.id,
      actorName: actor.name,
      createdAt: now,
    });
  });
  if (points > 0) {
    await recordOrderEvent(orderId, "OrderUpdated", `Earned ${points} loyalty point(s).`);
  }
  return points;
}

export async function adjustLoyaltyPoints(
  customerId: string,
  points: number,
  note: string,
): Promise<void> {
  await assertPermission("loyalty.manage");
  if (!Number.isInteger(points) || points === 0) throw new Error("Enter a non-zero whole number of points.");
  const trimmed = note.trim();
  if (trimmed === "") throw new Error("Enter a reason for the loyalty adjustment.");
  const now = new Date().toISOString();
  await laundryDb.transaction("rw", laundryDb.customers, laundryDb.loyaltyTransactions, async () => {
    const customer = await laundryDb.customers.get(customerId);
    if (!customer || customer.deletedAt !== null) throw new Error("This customer no longer exists.");
    const nextPoints = (customer.loyaltyPoints ?? 0) + points;
    if (nextPoints < 0) throw new Error("Adjustment would make loyalty points negative.");
    await laundryDb.customers.put({ ...customer, loyaltyPoints: nextPoints, updatedAt: now });
    const actor = await resolveActor();
    await laundryDb.loyaltyTransactions.add({
      id: newId(ID_PREFIX.loyalty),
      customerId,
      type: "Adjust",
      points,
      orderId: null,
      paymentId: null,
      note: trimmed,
      actorId: actor.id,
      actorName: actor.name,
      createdAt: now,
    });
  });
  await recordActivity({
    module: "Loyalty",
    entityType: "customer",
    entityId: customerId,
    action: "PointsAdjusted",
    summary: `Loyalty points adjusted by ${points}.`,
  });
}

export type PrepaidPackageInput = {
  id?: string;
  name: string;
  description: string;
  priceMinor: number;
  creditMinor: number;
  bonusMinor: number;
  validityDays: number;
  isActive: boolean;
};

export async function savePrepaidPackage(input: PrepaidPackageInput): Promise<PrepaidPackage> {
  await assertPermission("loyalty.manage");
  const name = requiredText(input.name, "Package name");
  const nameKey = normalizeCode(name);
  const now = new Date().toISOString();
  if (input.priceMinor < 0 || input.creditMinor <= 0 || input.bonusMinor < 0) {
    throw new Error("Prices and credit must be non-negative and credit must be positive.");
  }
  if (!Number.isInteger(input.validityDays) || input.validityDays <= 0) {
    throw new Error("Validity days must be a positive whole number.");
  }
  const all = await laundryDb.prepaidPackages.toArray();
  if (all.some((pkg) => pkg.nameKey === nameKey && pkg.id !== input.id)) {
    throw new Error("A package with this name already exists.");
  }
  if (input.id) {
    const existing = await laundryDb.prepaidPackages.get(input.id);
    if (!existing || existing.deletedAt !== null) throw new Error("This package no longer exists.");
    const next: PrepaidPackage = {
      ...existing,
      name,
      nameKey,
      description: input.description.trim(),
      priceMinor: Math.round(input.priceMinor),
      creditMinor: Math.round(input.creditMinor),
      bonusMinor: Math.round(input.bonusMinor),
      validityDays: input.validityDays,
      isActive: input.isActive,
      updatedAt: now,
    };
    await laundryDb.prepaidPackages.put(next);
    return next;
  }
  const created: PrepaidPackage = {
    id: newId(ID_PREFIX.package),
    name,
    nameKey,
    description: input.description.trim(),
    priceMinor: Math.round(input.priceMinor),
    creditMinor: Math.round(input.creditMinor),
    bonusMinor: Math.round(input.bonusMinor),
    validityDays: input.validityDays,
    isActive: input.isActive,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await laundryDb.prepaidPackages.add(created);
  return created;
}

export async function archivePrepaidPackage(id: string): Promise<void> {
  await assertPermission("loyalty.manage");
  const pkg = await laundryDb.prepaidPackages.get(id);
  if (!pkg || pkg.deletedAt !== null) throw new Error("This package no longer exists.");
  const now = new Date().toISOString();
  await laundryDb.prepaidPackages.put({
    ...pkg,
    isActive: false,
    nameKey: `DELETED-${pkg.id}-${pkg.nameKey ?? pkg.name}`,
    deletedAt: now,
    updatedAt: now,
  });
}

export async function issueCustomerPackage(input: {
  customerId: string;
  packageId: string;
  paidMethod: PaymentMethod | null;
  paidAmountMinor: number;
  reference?: string;
}): Promise<CustomerPackage> {
  await assertPermission("loyalty.manage");
  const pkg = await laundryDb.prepaidPackages.get(input.packageId);
  if (!pkg || pkg.deletedAt !== null || !pkg.isActive) throw new Error("This package is unavailable.");
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt = new Date(now.getTime() + pkg.validityDays * 24 * 60 * 60 * 1000).toISOString();
  const totalCredit = pkg.creditMinor + pkg.bonusMinor;
  const issued = await laundryDb.transaction(
    "rw",
    laundryDb.customers,
    laundryDb.customerPackages,
    async () => {
      const customer = await laundryDb.customers.get(input.customerId);
      if (!customer || customer.deletedAt !== null) throw new Error("This customer no longer exists.");
      const created: CustomerPackage = {
        id: newId(ID_PREFIX.customerPackage),
        customerId: customer.id,
        packageId: pkg.id,
        name: pkg.name,
        originalCreditMinor: totalCredit,
        remainingCreditMinor: totalCredit,
        purchasedAt: nowIso,
        expiresAt,
        status: "Active",
        paidAmountMinor: Math.round(input.paidAmountMinor),
        paidMethod: input.paidMethod,
        source: "Purchase",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await laundryDb.customerPackages.add(created);
      await laundryDb.customers.put({
        ...customer,
        creditBalance: (customer.creditBalance ?? 0) + totalCredit,
        updatedAt: nowIso,
      });
      return created;
    },
  );
  await recordActivity({
    module: "Loyalty",
    entityType: "customerPackage",
    entityId: issued.id,
    action: "Issued",
    summary: `Issued ${pkg.name} (${totalCredit / 100}).`,
  });
  return issued;
}

export async function expireCustomerPackages(now = new Date()): Promise<void> {
  const packages = await laundryDb.customerPackages.toArray();
  const expired = packages.filter(
    (pkg) =>
      pkg.status === "Active" &&
      pkg.expiresAt !== null &&
      new Date(pkg.expiresAt).getTime() <= now.getTime() &&
      pkg.remainingCreditMinor > 0,
  );
  for (const pkg of expired) {
    await laundryDb.transaction("rw", laundryDb.customerPackages, laundryDb.customers, async () => {
      const fresh = await laundryDb.customerPackages.get(pkg.id);
      if (!fresh || fresh.status !== "Active") return;
      await laundryDb.customerPackages.put({ ...fresh, status: "Expired", updatedAt: now.toISOString() });
      const customer = await laundryDb.customers.get(fresh.customerId);
      if (customer) {
        await laundryDb.customers.put({
          ...customer,
          creditBalance: Math.max(0, (customer.creditBalance ?? 0) - fresh.remainingCreditMinor),
          updatedAt: now.toISOString(),
        });
      }
    });
  }
}

export type SubscriptionPlanInput = {
  id?: string;
  name: string;
  description: string;
  priceMinor: number;
  creditMinor: number;
  interval: "Weekly" | "Monthly" | "Quarterly";
  isActive: boolean;
};

export async function saveSubscriptionPlan(input: SubscriptionPlanInput): Promise<SubscriptionPlan> {
  await assertPermission("loyalty.manage");
  const name = requiredText(input.name, "Plan name");
  const nameKey = normalizeCode(name);
  const all = await laundryDb.subscriptionPlans.toArray();
  if (all.some((plan) => plan.nameKey === nameKey && plan.id !== input.id)) {
    throw new Error("A subscription plan with this name already exists.");
  }
  if (input.priceMinor < 0 || input.creditMinor <= 0) throw new Error("Enter valid plan amounts.");
  const now = new Date().toISOString();
  if (input.id) {
    const existing = await laundryDb.subscriptionPlans.get(input.id);
    if (!existing || existing.deletedAt !== null) throw new Error("This plan no longer exists.");
    const next: SubscriptionPlan = {
      ...existing,
      name,
      nameKey,
      description: input.description.trim(),
      priceMinor: Math.round(input.priceMinor),
      creditMinor: Math.round(input.creditMinor),
      interval: input.interval,
      isActive: input.isActive,
      updatedAt: now,
    };
    await laundryDb.subscriptionPlans.put(next);
    return next;
  }
  const created: SubscriptionPlan = {
    id: newId(ID_PREFIX.subscriptionPlan),
    name,
    nameKey,
    description: input.description.trim(),
    priceMinor: Math.round(input.priceMinor),
    creditMinor: Math.round(input.creditMinor),
    interval: input.interval,
    isActive: input.isActive,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await laundryDb.subscriptionPlans.add(created);
  return created;
}

function addInterval(date: Date, interval: SubscriptionPlan["interval"]): Date {
  const next = new Date(date);
  if (interval === "Weekly") next.setDate(next.getDate() + 7);
  else if (interval === "Monthly") next.setMonth(next.getMonth() + 1);
  else next.setMonth(next.getMonth() + 3);
  return next;
}

export async function subscribeCustomer(input: {
  customerId: string;
  planId: string;
  notes?: string;
}): Promise<CustomerSubscription> {
  await assertPermission("loyalty.manage");
  const plan = await laundryDb.subscriptionPlans.get(input.planId);
  if (!plan || plan.deletedAt !== null || !plan.isActive) throw new Error("This plan is unavailable.");
  const existing = await laundryDb.customerSubscriptions.where("customerId").equals(input.customerId).toArray();
  if (existing.some((sub) => sub.status === "Active" && sub.planId === plan.id)) {
    throw new Error("This customer already has an active subscription to this plan.");
  }
  const now = new Date().toISOString();
  const created: CustomerSubscription = {
    id: newId(ID_PREFIX.customerSubscription),
    customerId: input.customerId,
    planId: plan.id,
    status: "Active",
    startedAt: now,
    nextBillingAt: now,
    lastBilledAt: null,
    notes: (input.notes ?? "").trim(),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await laundryDb.customerSubscriptions.add(created);
  return created;
}

export async function setSubscriptionStatus(
  subscriptionId: string,
  status: CustomerSubscription["status"],
): Promise<CustomerSubscription> {
  await assertPermission("loyalty.manage");
  const existing = await laundryDb.customerSubscriptions.get(subscriptionId);
  if (!existing || existing.deletedAt !== null) throw new Error("This subscription no longer exists.");
  const next = { ...existing, status, updatedAt: new Date().toISOString() };
  await laundryDb.customerSubscriptions.put(next);
  return next;
}

export async function billSubscription(
  subscriptionId: string,
  paidMethod: PaymentMethod,
): Promise<SubscriptionBilling> {
  await assertPermission("loyalty.manage");
  const subscription = await laundryDb.customerSubscriptions.get(subscriptionId);
  if (!subscription || subscription.deletedAt !== null) throw new Error("This subscription no longer exists.");
  if (subscription.status !== "Active") throw new Error("Only active subscriptions can be billed.");
  const plan = await laundryDb.subscriptionPlans.get(subscription.planId);
  if (!plan || plan.deletedAt !== null) throw new Error("The subscription plan no longer exists.");
  const now = new Date();
  const nowIso = now.toISOString();
  const periodStart = new Date(subscription.nextBillingAt);
  const periodEnd = addInterval(periodStart, plan.interval);
  const nextBillingAt = addInterval(now > periodStart ? now : periodStart, plan.interval).toISOString();

  const billing = await laundryDb.transaction(
    "rw",
    laundryDb.customerSubscriptions,
    laundryDb.subscriptionBillings,
    laundryDb.customerPackages,
    laundryDb.customers,
    async () => {
      const freshSub = await laundryDb.customerSubscriptions.get(subscriptionId);
      if (!freshSub || freshSub.status !== "Active") throw new Error("Subscription is no longer active.");
      const freshPlan = await laundryDb.subscriptionPlans.get(freshSub.planId);
      if (!freshPlan) throw new Error("The subscription plan no longer exists.");
      const record: SubscriptionBilling = {
        id: newId(ID_PREFIX.subscriptionBilling),
        subscriptionId: freshSub.id,
        customerId: freshSub.customerId,
        periodStart: periodStart.toISOString(),
        periodEnd: periodEnd.toISOString(),
        amountMinor: freshPlan.priceMinor,
        creditMinor: freshPlan.creditMinor,
        status: "Paid",
        paidMethod,
        paidAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await laundryDb.subscriptionBillings.add(record);

      const expiresAt = addInterval(now, freshPlan.interval).toISOString();
      const customerPackage: CustomerPackage = {
        id: newId(ID_PREFIX.customerPackage),
        customerId: freshSub.customerId,
        packageId: null,
        name: `${freshPlan.name} — ${new Date(periodStart).toLocaleDateString()}`,
        originalCreditMinor: freshPlan.creditMinor,
        remainingCreditMinor: freshPlan.creditMinor,
        purchasedAt: nowIso,
        expiresAt,
        status: "Active",
        paidAmountMinor: 0,
        paidMethod: null,
        source: "Subscription",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await laundryDb.customerPackages.add(customerPackage);
      const customer = await laundryDb.customers.get(freshSub.customerId);
      if (customer) {
        await laundryDb.customers.put({
          ...customer,
          creditBalance: (customer.creditBalance ?? 0) + freshPlan.creditMinor,
          updatedAt: nowIso,
        });
      }
      await laundryDb.customerSubscriptions.put({
        ...freshSub,
        lastBilledAt: nowIso,
        nextBillingAt,
        updatedAt: nowIso,
      });
      return record;
    },
  );
  await recordActivity({
    module: "Loyalty",
    entityType: "subscriptionBilling",
    entityId: billing.id,
    action: "Billed",
    summary: `Subscription billed ${billing.amountMinor / 100}.`,
  });
  return billing;
}

export async function getCustomerLoyaltyLedger(customerId: string): Promise<LoyaltyTransaction[]> {
  const rows = await laundryDb.loyaltyTransactions.where("customerId").equals(customerId).toArray();
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
