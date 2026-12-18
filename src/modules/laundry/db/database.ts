import Dexie, { type EntityTable, type Transaction } from "dexie";
import { ID_PREFIX, newId } from "../lib/ids";
import { SCHEMA, SCHEMA_V2, SCHEMA_V3, SCHEMA_V4, SCHEMA_VERSION } from "./schema";
import type {
  ActivityLog,
  AppSettings,
  AppliedDiscount,
  CashDrawerSession,
  CashMovement,
  Category,
  Customer,
  CustomerAddress,
  CustomerContact,
  CustomerPackage,
  CustomerSubscription,
  Discount,
  DiscountItem,
  DiscountOverride,
  DiscountService,
  Employee,
  Expense,
  Garment,
  GarmentIssue,
  Item,
  LoyaltyTransaction,
  Machine,
  MachineMaintenanceLog,
  Order,
  OrderEmployee,
  OrderEvent,
  OrderLine,
  OrderLineConsumable,
  OrderLineEmployee,
  OrderMachine,
  OrderNote,
  OrderTag,
  OrderLineStatus,
  Payment,
  PrepaidPackage,
  PurchaseOrder,
  PurchaseOrderLine,
  Refund,
  Role,
  Service,
  ServiceConsumable,
  StockCount,
  StockCountLine,
  StockMovement,
  SubscriptionBilling,
  SubscriptionPlan,
  Supplier,
  Tag,
  User,
} from "./types";

type LegacyOrder = Order & { notes?: string | null };
type LegacyOrderLine = Omit<OrderLine, "status"> & {
  status: OrderLineStatus | "Delivered";
};

function token(): string {
  return `trk_${crypto.randomUUID().replace(/-/g, "")}`;
}

async function migrateV2ToV3(tx: Transaction): Promise<void> {
  const ordersTable = tx.table<LegacyOrder, string>("orders");
  const linesTable = tx.table<LegacyOrderLine, string>("orderLines");
  const itemsTable = tx.table<Item, string>("items");
  const movementsTable = tx.table<StockMovement, string>("stockMovements");
  const notesTable = tx.table<OrderNote, string>("orderNotes");

  const now = new Date().toISOString();
  const orders = await ordersTable.toArray();
  const ordersById = new Map(orders.map((order) => [order.id, order]));
  const postedStatuses = new Set(["Confirmed", "Fulfilled", "Refunded"]);

  for (const order of orders) {
    if (typeof order.notes === "string" && order.notes.trim() !== "") {
      const timestamp = order.updatedAt || order.createdAt || now;
      await notesTable.add({
        id: newId(ID_PREFIX.orderNote),
        orderId: order.id,
        body: order.notes.trim(),
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }
    if (Object.prototype.hasOwnProperty.call(order, "notes")) {
      const nextOrder: LegacyOrder = { ...order };
      delete nextOrder.notes;
      await ordersTable.put(nextOrder);
    }
  }

  const lines = await linesTable.toArray();
  for (const line of lines) {
    let next: LegacyOrderLine = line;
    if (line.status === "Delivered") {
      next = { ...line, status: "Claimed", updatedAt: now };
    }

    const order = ordersById.get(line.orderId);
    if (
      order &&
      order.deletedAt === null &&
      postedStatuses.has(order.status) &&
      next.deletedAt === null &&
      next.lineType !== "Service" &&
      next.status !== "Cancelled" &&
      next.status !== "Claimed"
    ) {
      next = { ...next, status: "Claimed", updatedAt: now };
    }

    if (next !== line) {
      await linesTable.put(next);
    }

    if (
      !order ||
      order.deletedAt !== null ||
      !postedStatuses.has(order.status) ||
      next.lineType !== "Item" ||
      !next.itemId ||
      next.status !== "Claimed"
    ) {
      continue;
    }

    const existing = await movementsTable
      .where("[sourceLineId+type]")
      .equals([next.id, "Sale"])
      .first();
    if (existing) continue;

    const item = await itemsTable.get(next.itemId);
    if (!item || item.deletedAt !== null) continue;

    const nextStock = item.stockQuantity - next.count;
    await itemsTable.put({ ...item, stockQuantity: nextStock, updatedAt: now });
    await movementsTable.add({
      id: newId(ID_PREFIX.stockMovement),
      itemId: item.id,
      orderId: order.id,
      sourceLineId: next.id,
      type: "Sale",
      quantity: -next.count,
      allowNegativeOverride: nextStock < 0,
      note: null,
      createdAt: order.updatedAt || order.createdAt || now,
    });
  }
}

async function migrateV3ToV4(tx: Transaction): Promise<void> {
  const now = new Date().toISOString();

  const customers = await tx.table<Customer, string>("customers").toArray();
  for (const row of customers) {
    await tx.table("customers").put({
      ...row,
      email: row.email ?? null,
      notes: row.notes ?? null,
      loyaltyPoints: row.loyaltyPoints ?? 0,
      creditBalance: row.creditBalance ?? 0,
    });
  }

  const services = await tx.table<Service, string>("services").toArray();
  for (const row of services) {
    await tx.table("services").put({
      ...row,
      categoryId: row.categoryId ?? null,
      cost: row.cost ?? 0,
    });
  }

  const items = await tx.table<Item, string>("items").toArray();
  for (const row of items) {
    await tx.table("items").put({
      ...row,
      categoryId: row.categoryId ?? null,
      cost: row.cost ?? 0,
      defaultSupplierId: row.defaultSupplierId ?? null,
    });
  }

  const orders = await tx.table<Order, string>("orders").toArray();
  for (const row of orders) {
    await tx.table("orders").put({
      ...row,
      dueAt: row.dueAt ?? null,
      estimatedMinutesTotal: row.estimatedMinutesTotal ?? null,
      trackingToken: row.trackingToken ?? token(),
      sourceOrderId: row.sourceOrderId ?? null,
      loyaltyAwardedAt: row.loyaltyAwardedAt ?? null,
      suppressedAutoDiscountIds: row.suppressedAutoDiscountIds ?? [],
    });
  }

  const lines = await tx.table<OrderLine, string>("orderLines").toArray();
  for (const row of lines) {
    await tx.table("orderLines").put({
      ...row,
      unitCostSnapshot: row.unitCostSnapshot ?? 0,
      estimatedMinutesSnapshot: row.estimatedMinutesSnapshot ?? null,
      startedAt: row.startedAt ?? null,
      readyAt: row.readyAt ?? null,
      claimedAt: row.claimedAt ?? null,
      dueAt: row.dueAt ?? null,
    });
  }

  const discounts = await tx.table<Discount, string>("discounts").toArray();
  for (const row of discounts) {
    await tx.table("discounts").put({
      ...row,
      isAutomatic: row.isAutomatic ?? false,
      stackable: row.stackable ?? true,
      priority: row.priority ?? 100,
    });
  }

  const applied = await tx.table<AppliedDiscount, string>("appliedDiscounts").toArray();
  for (const row of applied) {
    await tx.table("appliedDiscounts").put({
      ...row,
      source: row.source ?? "Manual",
      overrideReason: row.overrideReason ?? null,
    });
  }

  const payments = await tx.table<Payment, string>("payments").toArray();
  for (const row of payments) {
    await tx.table("payments").put({
      ...row,
      isDeposit: row.isDeposit ?? false,
      tenderedAmount: row.tenderedAmount ?? null,
      changeAmount: row.changeAmount ?? null,
      voidedAt: row.voidedAt ?? null,
      voidReason: row.voidReason ?? null,
      redeemedPoints: row.redeemedPoints ?? null,
      creditAllocations: row.creditAllocations ?? null,
    });
  }

  const movements = await tx.table<StockMovement, string>("stockMovements").toArray();
  for (const row of movements) {
    await tx.table("stockMovements").put({
      ...row,
      reason: row.reason ?? null,
      correctionOfMovementId: row.correctionOfMovementId ?? null,
      unitCost: row.unitCost ?? null,
    });
  }

  const events = await tx.table<OrderEvent, string>("orderEvents").toArray();
  for (const row of events) {
    if (row.actorName === undefined) {
      await tx.table("orderEvents").put({
        ...row,
        actorId: row.actorId ?? null,
        actorName: row.actorName ?? "System (pre-upgrade)",
        orderLineId: row.orderLineId ?? null,
        metadata: row.metadata ?? null,
      });
    }
  }

  void now;
}

async function migrateV4ToV5(tx: Transaction): Promise<void> {
  const usersTable = tx.table<User, string>("users");
  const users = await usersTable.toArray();
  const byEmployee = new Map<string, User[]>();
  for (const user of users) {
    if (user.deletedAt !== null || !user.employeeId) continue;
    const group = byEmployee.get(user.employeeId) ?? [];
    group.push(user);
    byEmployee.set(user.employeeId, group);
  }
  for (const group of byEmployee.values()) {
    if (group.length <= 1) continue;
    const [, ...duplicates] = [...group].sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      const updated = b.updatedAt.localeCompare(a.updatedAt);
      if (updated !== 0) return updated;
      return a.id.localeCompare(b.id);
    });
    for (const user of duplicates) {
      await usersTable.put({ ...user, employeeId: null });
    }
  }
}

export class LaundryDB extends Dexie {
  customers!: EntityTable<Customer, "id">;
  customerContacts!: EntityTable<CustomerContact, "id">;
  customerAddresses!: EntityTable<CustomerAddress, "id">;
  services!: EntityTable<Service, "id">;
  serviceConsumables!: EntityTable<ServiceConsumable, "id">;
  items!: EntityTable<Item, "id">;
  orders!: EntityTable<Order, "id">;
  orderLines!: EntityTable<OrderLine, "id">;
  orderLineConsumables!: EntityTable<OrderLineConsumable, "id">;
  orderEvents!: EntityTable<OrderEvent, "id">;
  employees!: EntityTable<Employee, "id">;
  orderEmployees!: EntityTable<OrderEmployee, "id">;
  discounts!: EntityTable<Discount, "id">;
  discountServices!: EntityTable<DiscountService, "id">;
  discountItems!: EntityTable<DiscountItem, "id">;
  appliedDiscounts!: EntityTable<AppliedDiscount, "id">;
  payments!: EntityTable<Payment, "id">;
  refunds!: EntityTable<Refund, "id">;
  stockMovements!: EntityTable<StockMovement, "id">;
  tags!: EntityTable<Tag, "id">;
  orderTags!: EntityTable<OrderTag, "id">;
  orderNotes!: EntityTable<OrderNote, "id">;
  settings!: EntityTable<AppSettings, "id">;
  roles!: EntityTable<Role, "id">;
  users!: EntityTable<User, "id">;
  activityLog!: EntityTable<ActivityLog, "id">;
  categories!: EntityTable<Category, "id">;
  orderLineEmployees!: EntityTable<OrderLineEmployee, "id">;
  machines!: EntityTable<Machine, "id">;
  machineMaintenanceLogs!: EntityTable<MachineMaintenanceLog, "id">;
  orderMachines!: EntityTable<OrderMachine, "id">;
  garments!: EntityTable<Garment, "id">;
  garmentIssues!: EntityTable<GarmentIssue, "id">;
  loyaltyTransactions!: EntityTable<LoyaltyTransaction, "id">;
  prepaidPackages!: EntityTable<PrepaidPackage, "id">;
  customerPackages!: EntityTable<CustomerPackage, "id">;
  subscriptionPlans!: EntityTable<SubscriptionPlan, "id">;
  customerSubscriptions!: EntityTable<CustomerSubscription, "id">;
  subscriptionBillings!: EntityTable<SubscriptionBilling, "id">;
  suppliers!: EntityTable<Supplier, "id">;
  purchaseOrders!: EntityTable<PurchaseOrder, "id">;
  purchaseOrderLines!: EntityTable<PurchaseOrderLine, "id">;
  stockCounts!: EntityTable<StockCount, "id">;
  stockCountLines!: EntityTable<StockCountLine, "id">;
  expenses!: EntityTable<Expense, "id">;
  cashDrawerSessions!: EntityTable<CashDrawerSession, "id">;
  cashMovements!: EntityTable<CashMovement, "id">;
  discountOverrides!: EntityTable<DiscountOverride, "id">;

  constructor() {
    super("laundry");
    this.version(2).stores(SCHEMA_V2);
    this.version(3).stores(SCHEMA_V3).upgrade(migrateV2ToV3);
    this.version(4).stores(SCHEMA_V4).upgrade(migrateV3ToV4);
    this.version(SCHEMA_VERSION).stores(SCHEMA).upgrade(migrateV4ToV5);
  }
}

export const laundryDb = new LaundryDB();
