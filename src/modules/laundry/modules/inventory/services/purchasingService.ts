import { laundryDb } from "../../../db/database";
import type {
  PurchaseOrder,
  PurchaseOrderLine,
  StockCount,
  StockCountLine,
  Supplier,
  StockMovement,
} from "../../../db/types";
import { ID_PREFIX, newId } from "../../../lib/ids";
import { requiredText } from "../../../lib/validation";
import { assertPermission, resolveActor } from "../../auth/services/actor";
import { recordActivity } from "../../audit/services/activityService";

export type SupplierInput = {
  id?: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  isActive: boolean;
};

export async function saveSupplier(input: SupplierInput): Promise<Supplier> {
  await assertPermission("inventory.purchase");
  const name = requiredText(input.name, "Supplier name");
  const nameKey = name.toUpperCase();
  const all = await laundryDb.suppliers.toArray();
  if (all.some((supplier) => supplier.nameKey === nameKey && supplier.id !== input.id)) {
    throw new Error("A supplier with this name already exists.");
  }
  const now = new Date().toISOString();
  if (input.id) {
    const existing = await laundryDb.suppliers.get(input.id);
    if (!existing || existing.deletedAt !== null) throw new Error("This supplier no longer exists.");
    const next: Supplier = {
      ...existing,
      name,
      nameKey,
      contactPerson: input.contactPerson.trim(),
      phone: input.phone.trim(),
      email: input.email.trim(),
      address: input.address.trim(),
      notes: input.notes.trim(),
      isActive: input.isActive,
      updatedAt: now,
    };
    await laundryDb.suppliers.put(next);
    return next;
  }
  const created: Supplier = {
    id: newId(ID_PREFIX.supplier),
    name,
    nameKey,
    contactPerson: input.contactPerson.trim(),
    phone: input.phone.trim(),
    email: input.email.trim(),
    address: input.address.trim(),
    notes: input.notes.trim(),
    isActive: input.isActive,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await laundryDb.suppliers.add(created);
  return created;
}

export async function archiveSupplier(id: string): Promise<void> {
  await assertPermission("inventory.purchase");
  const supplier = await laundryDb.suppliers.get(id);
  if (!supplier || supplier.deletedAt !== null) throw new Error("This supplier no longer exists.");
  const now = new Date().toISOString();
  await laundryDb.suppliers.put({
    ...supplier,
    isActive: false,
    nameKey: `DELETED-${supplier.id}-${supplier.nameKey ?? supplier.name}`,
    deletedAt: now,
    updatedAt: now,
  });
}

export type PurchaseOrderLineInput = {
  itemId: string;
  quantity: number;
  unitCost: number;
};

export type PurchaseOrderInput = {
  id?: string;
  supplierId: string;
  expectedAt: string | null;
  notes: string;
  lines: PurchaseOrderLineInput[];
};

async function nextPoNumber(): Promise<string> {
  const now = new Date();
  const prefix = `PO-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}-`;
  const existing = await laundryDb.purchaseOrders.where("poNumber").startsWith(prefix).toArray();
  let highest = 0;
  for (const po of existing) {
    const match = /(\d+)$/.exec(po.poNumber);
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return `${prefix}${String(highest + 1).padStart(4, "0")}`;
}

export async function savePurchaseOrder(
  input: PurchaseOrderInput,
): Promise<{ order: PurchaseOrder; lines: PurchaseOrderLine[] }> {
  await assertPermission("inventory.purchase");
  const supplier = await laundryDb.suppliers.get(input.supplierId);
  if (!supplier || supplier.deletedAt !== null) throw new Error("Select a valid supplier.");
  if (input.lines.length === 0) throw new Error("Add at least one purchase order line.");
  for (const line of input.lines) {
    if (!line.itemId) throw new Error("Every purchase order line needs an item.");
    if (!Number.isFinite(line.quantity) || line.quantity <= 0) throw new Error("PO quantities must be greater than zero.");
    if (!Number.isFinite(line.unitCost) || line.unitCost < 0) throw new Error("Unit cost must be zero or greater.");
  }
  const now = new Date().toISOString();
  const subtotal = input.lines.reduce((sum, line) => sum + Math.round(line.quantity * line.unitCost), 0);

  return laundryDb.transaction(
    "rw",
    laundryDb.purchaseOrders,
    laundryDb.purchaseOrderLines,
    laundryDb.items,
    async () => {
      if (input.id) {
        const existing = await laundryDb.purchaseOrders.get(input.id);
        if (!existing || existing.deletedAt !== null) throw new Error("This purchase order no longer exists.");
        if (existing.status !== "Draft") throw new Error("Only draft purchase orders can be edited.");
        const updated: PurchaseOrder = {
          ...existing,
          supplierId: supplier.id,
          expectedAt: input.expectedAt,
          notes: input.notes.trim(),
          subtotal,
          total: subtotal,
          updatedAt: now,
        };
        await laundryDb.purchaseOrders.put(updated);
        await laundryDb.purchaseOrderLines.where("purchaseOrderId").equals(existing.id).delete();
        const lines: PurchaseOrderLine[] = input.lines.map((line) => ({
          id: newId(ID_PREFIX.purchaseOrderLine),
          purchaseOrderId: existing.id,
          itemId: line.itemId,
          quantity: line.quantity,
          receivedQuantity: 0,
          unitCost: Math.round(line.unitCost),
          lineTotal: Math.round(line.quantity * line.unitCost),
        }));
        await laundryDb.purchaseOrderLines.bulkPut(lines);
        return { order: updated, lines };
      }
      const order: PurchaseOrder = {
        id: newId(ID_PREFIX.purchaseOrder),
        poNumber: await nextPoNumber(),
        supplierId: supplier.id,
        status: "Draft",
        orderedAt: null,
        expectedAt: input.expectedAt,
        receivedAt: null,
        notes: input.notes.trim(),
        subtotal,
        total: subtotal,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await laundryDb.purchaseOrders.add(order);
      const lines: PurchaseOrderLine[] = input.lines.map((line) => ({
        id: newId(ID_PREFIX.purchaseOrderLine),
        purchaseOrderId: order.id,
        itemId: line.itemId,
        quantity: line.quantity,
        receivedQuantity: 0,
        unitCost: Math.round(line.unitCost),
        lineTotal: Math.round(line.quantity * line.unitCost),
      }));
      await laundryDb.purchaseOrderLines.bulkPut(lines);
      return { order, lines };
    },
  );
}

export async function markPurchaseOrderOrdered(id: string): Promise<PurchaseOrder> {
  await assertPermission("inventory.purchase");
  const order = await laundryDb.purchaseOrders.get(id);
  if (!order || order.deletedAt !== null) throw new Error("This purchase order no longer exists.");
  if (order.status !== "Draft") throw new Error("Only draft purchase orders can be ordered.");
  const now = new Date().toISOString();
  const next = { ...order, status: "Ordered" as const, orderedAt: now, updatedAt: now };
  await laundryDb.purchaseOrders.put(next);
  await recordActivity({
    module: "Purchasing",
    entityType: "purchaseOrder",
    entityId: id,
    action: "Ordered",
    summary: `Purchase order ${order.poNumber} marked ordered.`,
  });
  return next;
}

export async function cancelPurchaseOrder(id: string): Promise<PurchaseOrder> {
  await assertPermission("inventory.purchase");
  const order = await laundryDb.purchaseOrders.get(id);
  if (!order || order.deletedAt !== null) throw new Error("This purchase order no longer exists.");
  if (order.status === "Received" || order.status === "Cancelled") {
    throw new Error(`${order.status} purchase orders cannot be cancelled.`);
  }
  const now = new Date().toISOString();
  const next = { ...order, status: "Cancelled" as const, updatedAt: now };
  await laundryDb.purchaseOrders.put(next);
  return next;
}

export async function receivePurchaseOrder(
  id: string,
  receipts: { lineId: string; quantity: number }[],
): Promise<PurchaseOrder> {
  await assertPermission("inventory.purchase");
  return laundryDb.transaction(
    "rw",
    [
      laundryDb.purchaseOrders,
      laundryDb.purchaseOrderLines,
      laundryDb.items,
      laundryDb.stockMovements,
    ],
    async () => {
      const order = await laundryDb.purchaseOrders.get(id);
      if (!order || order.deletedAt !== null) throw new Error("This purchase order no longer exists.");
      if (order.status !== "Ordered" && order.status !== "PartiallyReceived") {
        throw new Error("Order the purchase order before receiving stock.");
      }
      const lines = await laundryDb.purchaseOrderLines.where("purchaseOrderId").equals(id).toArray();
      const now = new Date().toISOString();
      let receivedAny = false;
      for (const receipt of receipts) {
        if (!Number.isFinite(receipt.quantity) || receipt.quantity <= 0) continue;
        const line = lines.find((candidate) => candidate.id === receipt.lineId);
        if (!line) throw new Error("A purchase order line no longer exists.");
        const remaining = line.quantity - line.receivedQuantity;
        if (receipt.quantity > remaining + 1e-9) {
          throw new Error("Received quantity exceeds the ordered quantity.");
        }
        const item = await laundryDb.items.get(line.itemId);
        if (!item || item.deletedAt !== null) throw new Error("A purchase order item no longer exists.");
        const oldStock = item.stockQuantity;
        const oldCost = item.cost ?? 0;
        const newStock = oldStock + receipt.quantity;
        const weightedCost =
          oldStock > 0 && newStock > 0
            ? Math.round((oldStock * oldCost + receipt.quantity * line.unitCost) / newStock)
            : line.unitCost;
        await laundryDb.items.put({
          ...item,
          stockQuantity: newStock,
          cost: weightedCost,
          updatedAt: now,
        });
        const movement: StockMovement = {
          id: newId(ID_PREFIX.stockMovement),
          itemId: item.id,
          type: "PurchaseReceipt",
          quantity: receipt.quantity,
          allowNegativeOverride: false,
          note: `PO ${order.poNumber}`,
          reason: "Purchase receipt",
          unitCost: line.unitCost,
          createdAt: now,
        };
        await laundryDb.stockMovements.add(movement);
        await laundryDb.purchaseOrderLines.put({
          ...line,
          receivedQuantity: line.receivedQuantity + receipt.quantity,
        });
        line.receivedQuantity += receipt.quantity;
        receivedAny = true;
      }
      const refreshed = await laundryDb.purchaseOrderLines.where("purchaseOrderId").equals(id).toArray();
      const fullyReceived = refreshed.every((line) => line.receivedQuantity >= line.quantity);
      const anyReceived = refreshed.some((line) => line.receivedQuantity > 0);
      const next: PurchaseOrder = {
        ...order,
        status: fullyReceived ? "Received" : anyReceived ? "PartiallyReceived" : order.status,
        receivedAt: fullyReceived ? now : order.receivedAt,
        updatedAt: now,
      };
      await laundryDb.purchaseOrders.put(next);
      if (receivedAny) {
        await recordActivity({
          module: "Purchasing",
          entityType: "purchaseOrder",
          entityId: id,
          action: "Received",
          summary: `Received stock for ${order.poNumber}.`,
        });
      }
      return next;
    },
  );
}

export type StockCountInput = {
  scope: StockCount["scope"];
  categoryId: string | null;
  itemIds?: string[];
  notes: string;
};

export async function createStockCount(input: StockCountInput): Promise<StockCount> {
  await assertPermission("inventory.count");
  const items = (await laundryDb.items.toArray()).filter((item) => {
    if (item.deletedAt !== null) return false;
    if (input.scope === "Selected") return (input.itemIds ?? []).includes(item.id);
    if (input.scope === "Category") return input.categoryId === null || item.categoryId === input.categoryId;
    return true;
  });
  if (items.length === 0) throw new Error("No items matched this count scope.");
  const now = new Date().toISOString();
  const dateCode = `${now.slice(0, 10).replace(/-/g, "")}`;
  const existing = await laundryDb.stockCounts.toArray();
  let highest = 0;
  for (const count of existing) {
    if (!count.countNumber.startsWith(`SC-${dateCode}-`)) continue;
    const match = /(\d+)$/.exec(count.countNumber);
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  const count: StockCount = {
    id: newId(ID_PREFIX.stockCount),
    countNumber: `SC-${dateCode}-${String(highest + 1).padStart(4, "0")}`,
    status: "Draft",
    scope: input.scope,
    categoryId: input.categoryId,
    notes: input.notes.trim(),
    startedAt: now,
    postedAt: null,
    postedByActorName: null,
    createdAt: now,
    updatedAt: now,
  };
  const lines: StockCountLine[] = items.map((item) => ({
    id: newId(ID_PREFIX.stockCountLine),
    stockCountId: count.id,
    itemId: item.id,
    systemQuantity: item.stockQuantity,
    countedQuantity: null,
    variance: 0,
    note: "",
  }));
  await laundryDb.transaction(
    "rw",
    laundryDb.stockCounts,
    laundryDb.stockCountLines,
    async () => {
      await laundryDb.stockCounts.add(count);
      await laundryDb.stockCountLines.bulkPut(lines);
    },
  );
  return count;
}

export async function saveStockCountLine(line: StockCountLine): Promise<void> {
  await assertPermission("inventory.count");
  await laundryDb.stockCountLines.put(line);
}

export async function postStockCount(countId: string): Promise<StockCount> {
  await assertPermission("inventory.count");
  return laundryDb.transaction(
    "rw",
    laundryDb.stockCounts,
    laundryDb.stockCountLines,
    laundryDb.items,
    laundryDb.stockMovements,
    async () => {
      const count = await laundryDb.stockCounts.get(countId);
      if (!count) throw new Error("This stock count no longer exists.");
      if (count.status === "Posted" || count.status === "Cancelled") {
        throw new Error(`This stock count is already ${count.status.toLowerCase()}.`);
      }
      const lines = await laundryDb.stockCountLines.where("stockCountId").equals(countId).toArray();
      if (lines.some((line) => line.countedQuantity === null)) {
        throw new Error("Enter a counted quantity for every item before posting.");
      }
      const actor = await resolveActor();
      const now = new Date().toISOString();
      for (const line of lines) {
        const counted = Number(line.countedQuantity);
        if (!Number.isFinite(counted) || counted < 0) throw new Error("Counted quantities must be zero or greater.");
        const item = await laundryDb.items.get(line.itemId);
        if (!item) continue;
        const difference = counted - item.stockQuantity;
        if (difference !== 0) {
          await laundryDb.items.put({
            ...item,
            stockQuantity: counted,
            updatedAt: now,
          });
          await laundryDb.stockMovements.add({
            id: newId(ID_PREFIX.stockMovement),
            itemId: item.id,
            type: "CycleCount",
            quantity: difference,
            allowNegativeOverride: counted < 0,
            note: `Cycle count ${count.countNumber}`,
            reason: "Cycle count",
            createdAt: now,
          });
        }
        await laundryDb.stockCountLines.put({
          ...line,
          variance: counted - line.systemQuantity,
        });
      }
      const next: StockCount = {
        ...count,
        status: "Posted",
        postedAt: now,
        postedByActorName: actor.name,
        updatedAt: now,
      };
      await laundryDb.stockCounts.put(next);
      await recordActivity({
        module: "Inventory",
        entityType: "stockCount",
        entityId: countId,
        action: "Posted",
        summary: `Cycle count ${count.countNumber} posted (${lines.length} items).`,
      });
      return next;
    },
  );
}

export async function cancelStockCount(countId: string): Promise<StockCount> {
  await assertPermission("inventory.count");
  const count = await laundryDb.stockCounts.get(countId);
  if (!count) throw new Error("This stock count no longer exists.");
  if (count.status === "Posted") throw new Error("Posted counts cannot be cancelled.");
  const now = new Date().toISOString();
  const next = { ...count, status: "Cancelled" as const, updatedAt: now };
  await laundryDb.stockCounts.put(next);
  return next;
}
