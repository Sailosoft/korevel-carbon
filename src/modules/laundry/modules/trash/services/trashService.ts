import { laundryDb } from "../../../db/database";
import type { Item, OrderLine, Role, Service, User } from "../../../db/types";
import { assertPermission } from "../../auth/services/actor";
import { recordActivity } from "../../audit/services/activityService";

export type TrashStoreKey =
  | "customers"
  | "services"
  | "items"
  | "orders"
  | "orderLines"
  | "employees"
  | "discounts"
  | "tags"
  | "users"
  | "roles"
  | "categories"
  | "machines"
  | "suppliers"
  | "purchaseOrders"
  | "expenses"
  | "prepaidPackages"
  | "subscriptionPlans"
  | "customerSubscriptions";

export type TrashItem = {
  key: string;
  storeKey: TrashStoreKey;
  storeLabel: string;
  id: string;
  title: string;
  subtitle: string;
  deletedAt: string;
};

function item(row: TrashStoreKey, storeLabel: string, id: string, title: string, subtitle: string, deletedAt: string | null): TrashItem | null {
  if (!deletedAt) return null;
  return {
    key: `${row}:${id}`,
    storeKey: row,
    storeLabel,
    id,
    title,
    subtitle,
    deletedAt,
  };
}

export async function listTrash(): Promise<TrashItem[]> {
  const [
    customers,
    services,
    items,
    orders,
    lines,
    employees,
    discounts,
    tags,
    users,
    roles,
    categories,
    machines,
    suppliers,
    purchaseOrders,
    expenses,
    prepaidPackages,
    subscriptionPlans,
    customerSubscriptions,
  ] = await Promise.all([
    laundryDb.customers.toArray(),
    laundryDb.services.toArray(),
    laundryDb.items.toArray(),
    laundryDb.orders.toArray(),
    laundryDb.orderLines.toArray(),
    laundryDb.employees.toArray(),
    laundryDb.discounts.toArray(),
    laundryDb.tags.toArray(),
    laundryDb.users.toArray(),
    laundryDb.roles.toArray(),
    laundryDb.categories.toArray(),
    laundryDb.machines.toArray(),
    laundryDb.suppliers.toArray(),
    laundryDb.purchaseOrders.toArray(),
    laundryDb.expenses.toArray(),
    laundryDb.prepaidPackages.toArray(),
    laundryDb.subscriptionPlans.toArray(),
    laundryDb.customerSubscriptions.toArray(),
  ]);

  const ordersById = new Map(orders.map((order) => [order.id, order]));
  const out: TrashItem[] = [];
  const push = (entry: TrashItem | null) => {
    if (entry) out.push(entry);
  };

  for (const row of customers) push(item("customers", "Customer", row.id, row.name, row.email ?? "Customer profile", row.deletedAt));
  for (const row of services) push(item("services", "Service", row.id, row.name, row.sku ?? "Service", row.deletedAt));
  for (const row of items) push(item("items", "Item", row.id, row.name, row.sku ?? "Item", row.deletedAt));
  for (const row of orders) push(item("orders", "Order", row.id, row.orderNumber, `${row.status} · ${row.total / 100}`, row.deletedAt));
  for (const row of lines) {
    if (row.deletedAt) {
      push(item("orderLines", "Order line", row.id, row.description, `${row.count} × ${row.unitPriceSnapshot / 100}`, row.deletedAt));
    }
  }
  for (const row of employees) push(item("employees", "Employee", row.id, row.name, row.role ?? "Employee", row.deletedAt));
  for (const row of discounts) push(item("discounts", "Discount", row.id, `${row.code} — ${row.name}`, row.type, row.deletedAt));
  for (const row of tags) push(item("tags", "Tag", row.id, row.name, "Tag", row.deletedAt));
  for (const row of users) push(item("users", "User", row.id, row.displayName, `@${row.username}`, row.deletedAt));
  for (const row of roles) push(item("roles", "Role", row.id, row.name, row.description || "Role", row.deletedAt));
  for (const row of categories) push(item("categories", "Category", row.id, row.name, row.kind, row.deletedAt));
  for (const row of machines) push(item("machines", "Machine", row.id, row.name, row.code, row.deletedAt));
  for (const row of suppliers) push(item("suppliers", "Supplier", row.id, row.name, row.contactPerson || "Supplier", row.deletedAt));
  for (const row of purchaseOrders) push(item("purchaseOrders", "Purchase order", row.id, row.poNumber, row.status, row.deletedAt));
  for (const row of expenses) push(item("expenses", "Expense", row.id, row.description, `${row.category} · ${row.amountMinor / 100}`, row.deletedAt));
  for (const row of prepaidPackages) push(item("prepaidPackages", "Prepaid package", row.id, row.name, "Package template", row.deletedAt));
  for (const row of subscriptionPlans) push(item("subscriptionPlans", "Subscription plan", row.id, row.name, row.interval, row.deletedAt));
  for (const row of customerSubscriptions) {
    const customer = customers.find((candidate) => candidate.id === row.customerId);
    push(item("customerSubscriptions", "Customer subscription", row.id, `${customer?.name ?? "Customer"} subscription`, row.status, row.deletedAt));
  }
  void ordersById;
  return out.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

async function assertUniqueSku(table: "services" | "items", id: string, sku: string | null | undefined): Promise<void> {
  if (!sku) return;
  const key = sku.trim().toUpperCase();
  if (!key) return;
  const rows = await laundryDb.table(table).toArray() as { id: string; skuKey?: string | null; deletedAt: string | null }[];
  if (rows.some((row) => row.id !== id && row.deletedAt === null && row.skuKey === key)) {
    throw new Error(`SKU ${sku} is already used by another record.`);
  }
}

async function restoreRow(storeKey: TrashStoreKey, id: string): Promise<void> {
  const now = new Date().toISOString();
  const update = async <T extends { id: string; deletedAt?: string | null }>(
    table: unknown,
    changes: (row: T) => Partial<T>,
  ) => {
    const typed = table as {
      get(id: string): Promise<T | undefined>;
      put(row: T): Promise<unknown>;
    };
    const row = await typed.get(id);
    if (!row) throw new Error("This record no longer exists.");
    await typed.put({ ...row, ...changes(row), deletedAt: null } as T);
  };
  switch (storeKey) {
    case "customers":
      await update<import("../../../db/types").Customer>(laundryDb.customers, () => ({ updatedAt: now }));
      return;
    case "services": {
      const row = await laundryDb.services.get(id);
      if (!row) throw new Error("This service no longer exists.");
      await assertUniqueSku("services", id, row.sku);
      const next: Service = {
        ...row,
        skuKey: row.sku ? row.sku.trim().toUpperCase() : row.skuKey,
        deletedAt: null,
        updatedAt: now,
      };
      await laundryDb.services.put(next);
      return;
    }
    case "items": {
      const row = await laundryDb.items.get(id);
      if (!row) throw new Error("This item no longer exists.");
      await assertUniqueSku("items", id, row.sku);
      const next: Item = { ...row, skuKey: row.sku ? row.sku.trim().toUpperCase() : row.skuKey, deletedAt: null, updatedAt: now };
      await laundryDb.items.put(next);
      return;
    }
    case "orders":
      await update<import("../../../db/types").Order>(laundryDb.orders, () => ({ updatedAt: now }));
      return;
    case "orderLines": {
      const line = await laundryDb.orderLines.get(id);
      if (!line) throw new Error("This line no longer exists.");
      const order = await laundryDb.orders.get(line.orderId);
      if (!order || order.deletedAt !== null) throw new Error("Restore the parent order first.");
      if (order.status !== "Draft") throw new Error("Only lines on draft orders can be restored.");
      const next: OrderLine = { ...line, deletedAt: null, updatedAt: now };
      await laundryDb.orderLines.put(next);
      const { recalculateOrderWithin } = await import("../../orders/services/orderTotalsService");
      await laundryDb.transaction("rw", [laundryDb.orders, laundryDb.orderLines, laundryDb.appliedDiscounts, laundryDb.discounts, laundryDb.discountServices, laundryDb.discountItems], async () => {
        await recalculateOrderWithin(order.id);
      });
      return;
    }
    case "employees":
      await update<import("../../../db/types").Employee>(laundryDb.employees, () => ({ updatedAt: now }));
      return;
    case "discounts": {
      const row = await laundryDb.discounts.get(id);
      if (!row) throw new Error("This discount no longer exists.");
      const codeKey = row.code.trim().toUpperCase();
      const existing = await laundryDb.discounts.where("codeKey").equals(codeKey).first();
      if (existing && existing.id !== id) throw new Error(`Discount code ${row.code} is already in use.`);
      await laundryDb.discounts.put({ ...row, codeKey, deletedAt: null, updatedAt: now });
      return;
    }
    case "tags":
      await update<import("../../../db/types").Tag>(laundryDb.tags, () => ({ updatedAt: now }));
      return;
    case "users": {
      const row = await laundryDb.users.get(id);
      if (!row) throw new Error("This user no longer exists.");
      const usernameKey = row.username.trim().toUpperCase();
      const existing = await laundryDb.users.where("usernameKey").equals(usernameKey).first();
      if (existing && existing.id !== id) throw new Error(`Username ${row.username} is already in use.`);
      const next: User = { ...row, usernameKey, deletedAt: null, updatedAt: now };
      await laundryDb.users.put(next);
      return;
    }
    case "roles": {
      const row = await laundryDb.roles.get(id);
      if (!row) throw new Error("This role no longer exists.");
      const nameKey = row.name.trim().toUpperCase();
      const existing = await laundryDb.roles.where("nameKey").equals(nameKey).first();
      if (existing && existing.id !== id) throw new Error(`Role ${row.name} already exists.`);
      const next: Role = { ...row, nameKey, deletedAt: null, updatedAt: now };
      await laundryDb.roles.put(next);
      return;
    }
    case "categories": {
      const row = await laundryDb.categories.get(id);
      if (!row) throw new Error("This category no longer exists.");
      const nameKey = row.name.trim().toUpperCase();
      const existing = await laundryDb.categories.where("nameKey").equals(nameKey).first();
      if (existing && existing.id !== id) throw new Error("A category with this name already exists.");
      await laundryDb.categories.put({ ...row, nameKey, deletedAt: null, updatedAt: now });
      return;
    }
    case "machines": {
      const row = await laundryDb.machines.get(id);
      if (!row) throw new Error("This machine no longer exists.");
      const codeKey = row.code.trim().toUpperCase();
      const existing = await laundryDb.machines.where("codeKey").equals(codeKey).first();
      if (existing && existing.id !== id) throw new Error("Machine code is already in use.");
      await laundryDb.machines.put({ ...row, codeKey, deletedAt: null, updatedAt: now });
      return;
    }
    case "suppliers": {
      const row = await laundryDb.suppliers.get(id);
      if (!row) throw new Error("This supplier no longer exists.");
      const nameKey = row.name.trim().toUpperCase();
      const existing = await laundryDb.suppliers.where("nameKey").equals(nameKey).first();
      if (existing && existing.id !== id) throw new Error("A supplier with this name already exists.");
      await laundryDb.suppliers.put({ ...row, nameKey, deletedAt: null, updatedAt: now });
      return;
    }
    case "purchaseOrders":
      await update<import("../../../db/types").PurchaseOrder>(laundryDb.purchaseOrders, () => ({ updatedAt: now }));
      return;
    case "expenses":
      await update<import("../../../db/types").Expense>(laundryDb.expenses, () => ({ updatedAt: now }));
      return;
    case "prepaidPackages": {
      const row = await laundryDb.prepaidPackages.get(id);
      if (!row) throw new Error("This package no longer exists.");
      const nameKey = row.name.trim().toUpperCase();
      const existing = await laundryDb.prepaidPackages.where("nameKey").equals(nameKey).first();
      if (existing && existing.id !== id) throw new Error("A package with this name already exists.");
      await laundryDb.prepaidPackages.put({ ...row, nameKey, deletedAt: null, updatedAt: now });
      return;
    }
    case "subscriptionPlans": {
      const row = await laundryDb.subscriptionPlans.get(id);
      if (!row) throw new Error("This plan no longer exists.");
      const nameKey = row.name.trim().toUpperCase();
      const existing = await laundryDb.subscriptionPlans.where("nameKey").equals(nameKey).first();
      if (existing && existing.id !== id) throw new Error("A plan with this name already exists.");
      await laundryDb.subscriptionPlans.put({ ...row, nameKey, deletedAt: null, updatedAt: now });
      return;
    }
    case "customerSubscriptions":
      await update<import("../../../db/types").CustomerSubscription>(laundryDb.customerSubscriptions, () => ({ updatedAt: now }));
      return;
  }
}

async function purgeRow(storeKey: TrashStoreKey, id: string): Promise<void> {
  switch (storeKey) {
    case "customers": {
      const activeOrders = (await laundryDb.orders.where("customerId").equals(id).toArray()).filter((order) => order.deletedAt === null);
      if (activeOrders.length > 0) throw new Error("Customer has active orders; purge those first.");
      const packages = await laundryDb.customerPackages.where("customerId").equals(id).count();
      if (packages > 0) throw new Error("Customer still has package history; cannot purge.");
      await laundryDb.transaction("rw", [laundryDb.customers, laundryDb.customerContacts, laundryDb.customerAddresses], async () => {
        await laundryDb.customerContacts.where("customerId").equals(id).delete();
        await laundryDb.customerAddresses.where("customerId").equals(id).delete();
        await laundryDb.customers.delete(id);
      });
      return;
    }
    case "services": {
      const lines = (await laundryDb.orderLines.where("serviceId").equals(id).toArray()).filter((line) => line.deletedAt === null);
      if (lines.length > 0) throw new Error("Service is referenced by order lines.");
      await laundryDb.transaction("rw", [laundryDb.services, laundryDb.serviceConsumables, laundryDb.discountServices], async () => {
        await laundryDb.serviceConsumables.where("serviceId").equals(id).delete();
        await laundryDb.discountServices.where("serviceId").equals(id).delete();
        await laundryDb.services.delete(id);
      });
      return;
    }
    case "items": {
      const lines = (await laundryDb.orderLines.where("itemId").equals(id).toArray()).filter((line) => line.deletedAt === null);
      if (lines.length > 0) throw new Error("Item is referenced by order lines.");
      const recipeRows = await laundryDb.serviceConsumables.where("itemId").equals(id).count();
      if (recipeRows > 0) throw new Error("Item is used in service recipes.");
      await laundryDb.transaction("rw", [laundryDb.items, laundryDb.stockMovements, laundryDb.discountItems], async () => {
        await laundryDb.discountItems.where("itemId").equals(id).delete();
        await laundryDb.items.delete(id);
      });
      return;
    }
    case "orders": {
      const payments = await laundryDb.payments.where("orderId").equals(id).count();
      const refunds = await laundryDb.refunds.where("orderId").equals(id).count();
      if (payments > 0 || refunds > 0) throw new Error("Orders with payment/refund history cannot be purged.");
      const lines = await laundryDb.orderLines.where("orderId").equals(id).toArray();
      const lineIds = lines.map((line) => line.id);
      await laundryDb.transaction(
        "rw",
        [
          laundryDb.orders,
          laundryDb.orderLines,
          laundryDb.orderLineConsumables,
          laundryDb.orderEvents,
          laundryDb.orderTags,
          laundryDb.orderNotes,
          laundryDb.orderEmployees,
          laundryDb.orderLineEmployees,
          laundryDb.orderMachines,
          laundryDb.garments,
          laundryDb.garmentIssues,
          laundryDb.appliedDiscounts,
        ],
        async () => {
          for (const lineId of lineIds) {
            await laundryDb.orderLineConsumables.where("orderLineId").equals(lineId).delete();
            await laundryDb.orderLineEmployees.where("orderLineId").equals(lineId).delete();
            await laundryDb.appliedDiscounts.where("orderLineId").equals(lineId).delete();
          }
          await laundryDb.orderLines.where("orderId").equals(id).delete();
          await laundryDb.orderEvents.where("orderId").equals(id).delete();
          await laundryDb.orderTags.where("orderId").equals(id).delete();
          await laundryDb.orderNotes.where("orderId").equals(id).delete();
          await laundryDb.orderEmployees.where("orderId").equals(id).delete();
          await laundryDb.orderMachines.where("orderId").equals(id).delete();
          await laundryDb.garments.where("orderId").equals(id).delete();
          await laundryDb.garmentIssues.where("orderId").equals(id).delete();
          await laundryDb.orders.delete(id);
        },
      );
      return;
    }
    case "orderLines": {
      await laundryDb.transaction("rw", [laundryDb.orderLines, laundryDb.orderLineConsumables, laundryDb.orderLineEmployees, laundryDb.appliedDiscounts], async () => {
        await laundryDb.orderLineConsumables.where("orderLineId").equals(id).delete();
        await laundryDb.orderLineEmployees.where("orderLineId").equals(id).delete();
        await laundryDb.appliedDiscounts.where("orderLineId").equals(id).delete();
        await laundryDb.orderLines.delete(id);
      });
      return;
    }
    case "employees":
      await laundryDb.employees.delete(id);
      return;
    case "discounts": {
      const applications = await laundryDb.appliedDiscounts.where("discountId").equals(id).count();
      if (applications > 0) throw new Error("Discount has application history; cannot purge.");
      await laundryDb.transaction("rw", [laundryDb.discounts, laundryDb.discountServices, laundryDb.discountItems], async () => {
        await laundryDb.discountServices.where("discountId").equals(id).delete();
        await laundryDb.discountItems.where("discountId").equals(id).delete();
        await laundryDb.discounts.delete(id);
      });
      return;
    }
    case "tags": {
      const links = await laundryDb.orderTags.where("tagId").equals(id).count();
      if (links > 0) throw new Error("Tag is attached to orders; remove it from orders first.");
      await laundryDb.tags.delete(id);
      return;
    }
    case "users": {
      const user = await laundryDb.users.get(id);
      if (user) {
        const role = await laundryDb.roles.get(user.roleId);
        if (role?.isSuperAdmin) {
          const otherSupers = (await laundryDb.users.toArray()).filter(
            (candidate) => candidate.id !== id && candidate.deletedAt === null && candidate.isActive && candidate.roleId === role.id,
          );
          if (otherSupers.length === 0) throw new Error("Cannot purge the last SystemAdmin user.");
        }
      }
      await laundryDb.users.delete(id);
      return;
    }
    case "roles": {
      const users = (await laundryDb.users.toArray()).filter((user) => user.roleId === id && user.deletedAt === null);
      if (users.length > 0) throw new Error("Role is assigned to users; reassign them first.");
      await laundryDb.roles.delete(id);
      return;
    }
    case "categories": {
      const services = (await laundryDb.services.toArray()).filter((service) => service.categoryId === id && service.deletedAt === null);
      const items = (await laundryDb.items.toArray()).filter((item) => item.categoryId === id && item.deletedAt === null);
      if (services.length > 0 || items.length > 0) throw new Error("Category is still assigned to catalog records.");
      await laundryDb.categories.delete(id);
      return;
    }
    case "machines": {
      const active = (await laundryDb.orderMachines.where("machineId").equals(id).toArray()).filter((row) => row.releasedAt === null);
      if (active.length > 0) throw new Error("Machine has active order assignments.");
      await laundryDb.machines.delete(id);
      return;
    }
    case "suppliers": {
      const orders = (await laundryDb.purchaseOrders.toArray()).filter((po) => po.supplierId === id && po.deletedAt === null);
      if (orders.length > 0) throw new Error("Supplier has active purchase orders.");
      await laundryDb.suppliers.delete(id);
      return;
    }
    case "purchaseOrders": {
      const received = (await laundryDb.purchaseOrderLines.where("purchaseOrderId").equals(id).toArray()).some((line) => line.receivedQuantity > 0);
      if (received) throw new Error("Purchase order has received stock history; cannot purge.");
      await laundryDb.transaction("rw", [laundryDb.purchaseOrders, laundryDb.purchaseOrderLines], async () => {
        await laundryDb.purchaseOrderLines.where("purchaseOrderId").equals(id).delete();
        await laundryDb.purchaseOrders.delete(id);
      });
      return;
    }
    case "expenses":
      await laundryDb.expenses.delete(id);
      return;
    case "prepaidPackages": {
      const issued = await laundryDb.customerPackages.where("packageId").equals(id).count();
      if (issued > 0) throw new Error("Package has issued customer instances.");
      await laundryDb.prepaidPackages.delete(id);
      return;
    }
    case "subscriptionPlans": {
      const subs = await laundryDb.customerSubscriptions.where("planId").equals(id).count();
      if (subs > 0) throw new Error("Plan has customer subscriptions.");
      await laundryDb.subscriptionPlans.delete(id);
      return;
    }
    case "customerSubscriptions": {
      const billings = await laundryDb.subscriptionBillings.where("subscriptionId").equals(id).count();
      if (billings > 0) throw new Error("Subscription has billing history.");
      await laundryDb.customerSubscriptions.delete(id);
      return;
    }
  }
}

export async function restoreTrashItem(storeKey: TrashStoreKey, id: string): Promise<void> {
  await assertPermission("trash.manage");
  await restoreRow(storeKey, id);
  await recordActivity({
    module: "Trash",
    entityType: storeKey,
    entityId: id,
    action: "Restored",
    summary: `Restored ${storeKey} record ${id}.`,
  });
}

export async function purgeTrashItem(storeKey: TrashStoreKey, id: string): Promise<void> {
  await assertPermission("trash.manage");
  await purgeRow(storeKey, id);
  await recordActivity({
    module: "Trash",
    entityType: storeKey,
    entityId: id,
    action: "Purged",
    summary: `Permanently deleted ${storeKey} record ${id}.`,
  });
}
