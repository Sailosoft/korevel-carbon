import { laundryDb } from "../../../db/database";
import type {
  CashDrawerSession,
  CashDrawerSnapshot,
  CashMovement,
  CustomerPackage,
  Expense,
  Order,
  Payment,
  Refund,
  SubscriptionBilling,
} from "../../../db/types";
import { ID_PREFIX, newId } from "../../../lib/ids";
import { requiredText } from "../../../lib/validation";
import { assertPermission, resolveActor } from "../../auth/services/actor";
import { recordActivity } from "../../audit/services/activityService";

export type ExpenseInput = {
  id?: string;
  expenseAt: string;
  category: string;
  description: string;
  amountMinor: number;
  method: Expense["method"];
  reference: string;
  vendor: string;
  notes: string;
};

export async function saveExpense(input: ExpenseInput): Promise<Expense> {
  await assertPermission("finance.expenses");
  const description = requiredText(input.description, "Expense description");
  if (!Number.isFinite(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error("Expense amount must be greater than zero.");
  }
  const actor = await resolveActor();
  const now = new Date().toISOString();
  if (input.id) {
    const existing = await laundryDb.expenses.get(input.id);
    if (!existing || existing.deletedAt !== null) throw new Error("This expense no longer exists.");
    const next: Expense = {
      ...existing,
      expenseAt: input.expenseAt,
      category: requiredText(input.category, "Category"),
      description,
      amountMinor: Math.round(input.amountMinor),
      method: input.method,
      reference: input.reference.trim(),
      vendor: input.vendor.trim(),
      notes: input.notes.trim(),
      updatedAt: now,
    };
    await laundryDb.expenses.put(next);
    await recordActivity({
      module: "Expenses",
      entityType: "expense",
      entityId: next.id,
      action: "Updated",
      summary: `Expense updated: ${description}.`,
    });
    return next;
  }
  const created: Expense = {
    id: newId(ID_PREFIX.expense),
    expenseAt: input.expenseAt,
    category: requiredText(input.category, "Category"),
    description,
    amountMinor: Math.round(input.amountMinor),
    method: input.method,
    reference: input.reference.trim(),
    vendor: input.vendor.trim(),
    notes: input.notes.trim(),
    createdByActorId: actor.id,
    createdByActorName: actor.name,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await laundryDb.expenses.add(created);
  await recordActivity({
    module: "Expenses",
    entityType: "expense",
    entityId: created.id,
    action: "Created",
    summary: `Expense recorded: ${description}.`,
  });
  return created;
}

export async function deleteExpense(id: string): Promise<void> {
  await assertPermission("finance.expenses");
  const expense = await laundryDb.expenses.get(id);
  if (!expense || expense.deletedAt !== null) throw new Error("This expense no longer exists.");
  const now = new Date().toISOString();
  await laundryDb.expenses.put({ ...expense, deletedAt: now, updatedAt: now });
  await recordActivity({
    module: "Expenses",
    entityType: "expense",
    entityId: id,
    action: "Deleted",
    summary: `Expense deleted: ${expense.description}.`,
  });
}

export type DrawerData = {
  payments: Payment[];
  refunds: Refund[];
  expenses: Expense[];
  customerPackages: CustomerPackage[];
  subscriptionBillings: SubscriptionBilling[];
  cashMovements: CashMovement[];
  orders: Order[];
};

export function computeDrawerSnapshot(input: {
  session: Pick<CashDrawerSession, "openedAt" | "openingFloatMinor">;
  asOf: Date;
  data: DrawerData;
}): CashDrawerSnapshot {
  const start = new Date(input.session.openedAt).getTime();
  const end = input.asOf.getTime();
  const inWindow = (iso: string | null | undefined): boolean => {
    if (!iso) return false;
    const time = new Date(iso).getTime();
    return time >= start && time <= end;
  };

  const paymentsByMethod: Record<string, number> = {};
  const refundsByMethod: Record<string, number> = {};
  const paidPaymentIdsInWindow = new Set<string>();

  for (const payment of input.data.payments) {
    if (
      payment.status !== "Paid" &&
      payment.status !== "PartiallyRefunded" &&
      payment.status !== "Refunded"
    ) {
      continue;
    }
    if (!inWindow(payment.paidAt)) continue;
    paymentsByMethod[payment.method] = (paymentsByMethod[payment.method] ?? 0) + payment.amount;
    paidPaymentIdsInWindow.add(payment.id);
  }

  for (const refund of input.data.refunds) {
    if (refund.status !== "Completed" || !inWindow(refund.refundedAt)) continue;
    const payment = input.data.payments.find((candidate) => candidate.id === refund.paymentId);
    if (!payment) continue;
    refundsByMethod[payment.method] = (refundsByMethod[payment.method] ?? 0) + refund.amount;
  }

  const cashRefunds = refundsByMethod.Cash ?? 0;
  const cashExpenses = input.data.expenses
    .filter((expense) => expense.deletedAt === null && expense.method === "Cash" && inWindow(expense.expenseAt))
    .reduce((sum, expense) => sum + expense.amountMinor, 0);
  const packageCash = input.data.customerPackages
    .filter(
      (pkg) =>
        pkg.source === "Purchase" &&
        pkg.paidMethod === "Cash" &&
        pkg.paidAmountMinor > 0 &&
        inWindow(pkg.purchasedAt),
    )
    .reduce((sum, pkg) => sum + pkg.paidAmountMinor, 0);
  const subscriptionCash = input.data.subscriptionBillings
    .filter((billing) => billing.status === "Paid" && billing.paidMethod === "Cash" && inWindow(billing.paidAt))
    .reduce((sum, billing) => sum + billing.amountMinor, 0);
  const windowMovements = input.data.cashMovements.filter(
    (movement) => inWindow(movement.createdAt),
  );
  const manualCashNet =
    windowMovements.reduce((sum, movement) => sum + (movement.type === "CashIn" ? movement.amountMinor : -movement.amountMinor), 0);
  const cashPayments = paymentsByMethod.Cash ?? 0;
  const expectedCash =
    input.session.openingFloatMinor +
    cashPayments -
    cashRefunds -
    cashExpenses +
    packageCash +
    subscriptionCash +
    manualCashNet;

  const ordersInWindow = input.data.orders.filter(
    (order) =>
      order.deletedAt === null &&
      (order.status === "Pending" || order.status === "Confirmed" || order.status === "Fulfilled" || order.status === "Refunded") &&
      inWindow(order.createdAt),
  );
  return {
    paymentsByMethod,
    refundsByMethod,
    cashRefundsMinor: cashRefunds,
    cashExpensesMinor: cashExpenses,
    packageCashMinor: packageCash,
    subscriptionCashMinor: subscriptionCash,
    manualCashNetMinor: manualCashNet,
    expectedCashMinor: expectedCash,
    countedCashMinor: 0,
    varianceMinor: 0,
    salesTotalMinor: ordersInWindow.reduce((sum, order) => sum + order.total, 0),
    taxTotalMinor: ordersInWindow.reduce((sum, order) => sum + order.taxTotal, 0),
    orderCount: ordersInWindow.length,
  };
}

export async function loadDrawerData(): Promise<DrawerData> {
  const [payments, refunds, expenses, customerPackages, subscriptionBillings, cashMovements, orders] =
    await Promise.all([
      laundryDb.payments.toArray(),
      laundryDb.refunds.toArray(),
      laundryDb.expenses.toArray(),
      laundryDb.customerPackages.toArray(),
      laundryDb.subscriptionBillings.toArray(),
      laundryDb.cashMovements.toArray(),
      laundryDb.orders.toArray(),
    ]);
  return { payments, refunds, expenses, customerPackages, subscriptionBillings, cashMovements, orders };
}

export async function computeCurrentDrawer(sessionId: string, asOf = new Date()): Promise<CashDrawerSnapshot | null> {
  const session = await laundryDb.cashDrawerSessions.get(sessionId);
  if (!session) return null;
  const data = await loadDrawerData();
  const snapshot = computeDrawerSnapshot({ session, asOf, data });
  if (session.status === "Closed" && session.summary) return session.summary;
  return snapshot;
}

export async function openCashDrawer(openingFloatMinor: number, notes: string): Promise<CashDrawerSession> {
  await assertPermission("finance.drawer");
  if (!Number.isFinite(openingFloatMinor) || openingFloatMinor < 0) {
    throw new Error("Opening float must be zero or greater.");
  }
  const openSessions = await laundryDb.cashDrawerSessions.where("status").equals("Open").toArray();
  if (openSessions.some((session) => session.status === "Open")) {
    throw new Error("Close the open cash drawer session before opening another.");
  }
  const actor = await resolveActor();
  const now = new Date().toISOString();
  const session: CashDrawerSession = {
    id: newId(ID_PREFIX.drawerSession),
    status: "Open",
    openedAt: now,
    openedByActorId: actor.id,
    openedByActorName: actor.name,
    openingFloatMinor: Math.round(openingFloatMinor),
    closedAt: null,
    closedByActorId: null,
    closedByActorName: null,
    countedCashMinor: null,
    expectedCashMinor: null,
    varianceMinor: null,
    notes: notes.trim(),
    summary: null,
    createdAt: now,
    updatedAt: now,
  };
  await laundryDb.cashDrawerSessions.add(session);
  await recordActivity({
    module: "Cash Drawer",
    entityType: "cashDrawerSession",
    entityId: session.id,
    action: "Opened",
    summary: `Cash drawer opened with float ${session.openingFloatMinor / 100}.`,
  });
  return session;
}

export async function addCashMovement(input: {
  sessionId: string;
  type: CashMovement["type"];
  amountMinor: number;
  reason: string;
}): Promise<CashMovement> {
  await assertPermission("finance.drawer");
  if (!Number.isFinite(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error("Cash movement amount must be greater than zero.");
  }
  const reason = requiredText(input.reason, "Reason");
  const session = await laundryDb.cashDrawerSessions.get(input.sessionId);
  if (!session || session.status !== "Open") throw new Error("Cash drawer session is not open.");
  const actor = await resolveActor();
  const movement: CashMovement = {
    id: newId(ID_PREFIX.cashMovement),
    sessionId: session.id,
    type: input.type,
    amountMinor: Math.round(input.amountMinor),
    reason,
    actorId: actor.id,
    actorName: actor.name,
    createdAt: new Date().toISOString(),
  };
  await laundryDb.cashMovements.add(movement);
  await recordActivity({
    module: "Cash Drawer",
    entityType: "cashDrawerSession",
    entityId: session.id,
    action: input.type,
    summary: `${input.type} ${movement.amountMinor / 100}: ${reason}`,
  });
  return movement;
}

export async function closeCashDrawer(input: {
  sessionId: string;
  countedCashMinor: number;
  notes: string;
}): Promise<CashDrawerSession> {
  await assertPermission("finance.drawer");
  if (!Number.isFinite(input.countedCashMinor) || input.countedCashMinor < 0) {
    throw new Error("Counted cash must be zero or greater.");
  }
  const session = await laundryDb.cashDrawerSessions.get(input.sessionId);
  if (!session) throw new Error("Cash drawer session not found.");
  if (session.status !== "Open") throw new Error("This drawer session is already closed.");
  const now = new Date();
  const data = await loadDrawerData();
  const summary = computeDrawerSnapshot({ session, asOf: now, data });
  const counted = Math.round(input.countedCashMinor);
  summary.countedCashMinor = counted;
  summary.varianceMinor = counted - summary.expectedCashMinor;
  const actor = await resolveActor();
  const nowIso = now.toISOString();
  const next: CashDrawerSession = {
    ...session,
    status: "Closed",
    closedAt: nowIso,
    closedByActorId: actor.id,
    closedByActorName: actor.name,
    countedCashMinor: counted,
    expectedCashMinor: summary.expectedCashMinor,
    varianceMinor: summary.varianceMinor,
    notes: [session.notes, input.notes.trim()].filter((value) => value !== "").join("\n"),
    summary,
    updatedAt: nowIso,
  };
  await laundryDb.transaction("rw", laundryDb.cashDrawerSessions, async () => {
    const fresh = await laundryDb.cashDrawerSessions.get(input.sessionId);
    if (!fresh || fresh.status !== "Open") throw new Error("This drawer session is already closed.");
    await laundryDb.cashDrawerSessions.put(next);
  });
  await recordActivity({
    module: "Cash Drawer",
    entityType: "cashDrawerSession",
    entityId: session.id,
    action: "Closed",
    summary: `Drawer closed. Expected ${summary.expectedCashMinor / 100}, counted ${counted / 100}, variance ${summary.varianceMinor / 100}.`,
  });
  return next;
}
