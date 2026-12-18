import { laundryDb } from "../../../db/database";
import type {
  Item,
  Order,
  OrderLine,
  ServiceConsumable,
  StockMovement,
  StockMovementType,
} from "../../../db/types";
import { newId, ID_PREFIX } from "../../../lib/ids";
import { assertPermission } from "../../auth/services/actor";
import type {
  AdjustmentInput,
  ReservationLine,
  ReservationOrder,
  ReservedSource,
  RestockInput,
  StockRow,
} from "../types";

export function computeReservedMap(source: ReservedSource): Map<string, number> {
  const confirmedOrderIds = new Set(
    source.orders
      .filter((order) => order.status === "Confirmed" && order.deletedAt === null)
      .map((order) => order.id),
  );

  const recipeByService = new Map<string, Pick<ServiceConsumable, "serviceId" | "itemId" | "quantity">[]>();
  for (const consumable of source.consumables) {
    const list = recipeByService.get(consumable.serviceId);
    if (list) {
      list.push(consumable);
    } else {
      recipeByService.set(consumable.serviceId, [consumable]);
    }
  }

  const recipeByLine = new Map<string, Pick<ServiceConsumable, "serviceId" | "itemId" | "quantity">[]>();
  for (const consumable of source.lineConsumables) {
    const list = recipeByLine.get(consumable.orderLineId);
    const row = { serviceId: "", itemId: consumable.itemId, quantity: consumable.quantity };
    if (list) {
      list.push(row);
    } else {
      recipeByLine.set(consumable.orderLineId, [row]);
    }
  }

  const reserved = new Map<string, number>();
  for (const line of source.lines) {
    if (!confirmedOrderIds.has(line.orderId)) continue;
    if (line.deletedAt !== null) continue;
    if (line.lineType !== "Service" || !line.serviceId) continue;
    if (line.consumptionPostedAt !== null) continue;
    if (line.status === "Cancelled" || line.status === "Claimed") continue;

    const snapshot = recipeByLine.get(line.id);
    const usesSnapshot = line.consumablesSnapshotAt != null || (snapshot?.length ?? 0) > 0;
    const recipe = usesSnapshot ? snapshot ?? [] : recipeByService.get(line.serviceId);
    if (!recipe) continue;
    for (const consumable of recipe) {
      reserved.set(
        consumable.itemId,
        (reserved.get(consumable.itemId) ?? 0) + consumable.quantity * line.count,
      );
    }
  }

  return reserved;
}

export function buildStockRows(items: Item[], reserved: Map<string, number>): StockRow[] {
  return items.map((item) => {
    const reservedQuantity = reserved.get(item.id) ?? 0;
    const available = item.stockQuantity - reservedQuantity;
    const low = item.reorderLevel !== null && available <= item.reorderLevel;
    return {
      item,
      onHand: item.stockQuantity,
      reserved: reservedQuantity,
      available,
      low,
      suggestedQty: low ? suggestedReorderQuantity(item, available) : 0,
    };
  });
}

export function sortMovementsNewestFirst(movements: StockMovement[]): StockMovement[] {
  return [...movements].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function movementTone(type: StockMovementType): "success" | "warning" | "error" | "info" {
  if (type === "Restock") return "success";
  if (type === "Adjustment") return "warning";
  if (type === "ServiceConsumption" || type === "Sale") return "error";
  return "info";
}

export async function loadReservedMap(): Promise<Map<string, number>> {
  const [orders, lines, consumables, lineConsumables] = await Promise.all([
    laundryDb.orders.toArray(),
    laundryDb.orderLines.toArray(),
    laundryDb.serviceConsumables.toArray(),
    laundryDb.orderLineConsumables.toArray(),
  ]);
  return computeReservedMap({
    orders: orders.map((order): ReservationOrder => ({
      id: order.id,
      status: order.status,
      deletedAt: order.deletedAt,
    })),
    lines: lines.map((line): ReservationLine => ({
      id: line.id,
      orderId: line.orderId,
      lineType: line.lineType,
      serviceId: line.serviceId,
      status: line.status,
      consumptionPostedAt: line.consumptionPostedAt,
      consumablesSnapshotAt: line.consumablesSnapshotAt,
      count: line.count,
      deletedAt: line.deletedAt,
    })),
    consumables,
    lineConsumables,
  });
}

export async function restock(input: RestockInput): Promise<Item> {
  await assertPermission("inventory.manage");
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new Error("Restock quantity must be greater than zero.");
  }

  return laundryDb.transaction("rw", laundryDb.items, laundryDb.stockMovements, async () => {
    const item = await laundryDb.items.get(input.itemId);
    if (!item || item.deletedAt !== null) {
      throw new Error("This item no longer exists.");
    }
    const now = new Date().toISOString();
    const updated: Item = {
      ...item,
      stockQuantity: item.stockQuantity + input.quantity,
      updatedAt: now,
    };
    await laundryDb.items.put(updated);
    await laundryDb.stockMovements.add({
      id: newId(ID_PREFIX.stockMovement),
      itemId: item.id,
      type: "Restock",
      quantity: input.quantity,
      allowNegativeOverride: false,
      note: input.note.trim() === "" ? null : input.note.trim(),
      createdAt: now,
    });
    return updated;
  });
}

export async function adjust(input: AdjustmentInput): Promise<{ item: Item; negative: boolean }> {
  await assertPermission("inventory.manage");
  if (!Number.isFinite(input.quantity) || input.quantity === 0) {
    throw new Error("Adjustment quantity must be a non-zero number.");
  }

  return laundryDb.transaction("rw", laundryDb.items, laundryDb.stockMovements, async () => {
    const item = await laundryDb.items.get(input.itemId);
    if (!item || item.deletedAt !== null) {
      throw new Error("This item no longer exists.");
    }
    const now = new Date().toISOString();
    const nextStock = item.stockQuantity + input.quantity;
    const updated: Item = { ...item, stockQuantity: nextStock, updatedAt: now };
    await laundryDb.items.put(updated);
    await laundryDb.stockMovements.add({
      id: newId(ID_PREFIX.stockMovement),
      itemId: item.id,
      type: "Adjustment",
      quantity: input.quantity,
      allowNegativeOverride: nextStock < 0,
      note: input.note.trim() === "" ? null : input.note.trim(),
      reason: input.reason ?? null,
      createdAt: now,
    });
    return { item: updated, negative: nextStock < 0 };
  });
}

export type ReversalSummary = {
  count: number;
  items: { itemId: string; quantity: number }[];
};

const REVERSAL_TYPE: Partial<Record<StockMovementType, StockMovementType>> = {
  Sale: "SaleReversal",
  ServiceConsumption: "ServiceConsumptionReversal",
};

async function reversedIds(): Promise<Set<string>> {
  const all = await laundryDb.stockMovements.toArray();
  return new Set(
    all
      .map((movement) => movement.correctionOfMovementId)
      .filter((id): id is string => typeof id === "string" && id !== ""),
  );
}

async function reverseMovementsWithin(
  movements: StockMovement[],
  reason: string,
): Promise<ReversalSummary> {
  const already = await reversedIds();
  const now = new Date().toISOString();
  const restored: { itemId: string; quantity: number }[] = [];
  let count = 0;

  for (const original of movements) {
    if (already.has(original.id)) continue;
    const reversalType = REVERSAL_TYPE[original.type];
    if (!reversalType) continue;
    if (original.quantity >= 0) continue;
    const item = await laundryDb.items.get(original.itemId);
    if (!item) continue;
    const quantity = -original.quantity;
    await laundryDb.items.put({
      ...item,
      stockQuantity: item.stockQuantity + quantity,
      updatedAt: now,
    });
    await laundryDb.stockMovements.add({
      id: newId(ID_PREFIX.stockMovement),
      itemId: original.itemId,
      orderId: original.orderId,
      sourceLineId: original.sourceLineId,
      type: reversalType,
      quantity,
      allowNegativeOverride: false,
      note: `Reversal of ${original.type.toLowerCase()}`,
      reason,
      correctionOfMovementId: original.id,
      createdAt: now,
    });
    already.add(original.id);
    restored.push({ itemId: original.itemId, quantity });
    count += 1;
  }
  return { count, items: restored };
}

export async function reverseStockForLineWithin(
  lineId: string,
  reason: string,
): Promise<ReversalSummary> {
  const movements = await laundryDb.stockMovements
    .where("sourceLineId")
    .equals(lineId)
    .toArray();
  return reverseMovementsWithin(
    movements.filter((movement) => movement.type === "Sale" || movement.type === "ServiceConsumption"),
    reason,
  );
}

export async function reverseStockForOrderWithin(
  orderId: string,
  reason: string,
): Promise<ReversalSummary> {
  const movements = await laundryDb.stockMovements.where("orderId").equals(orderId).toArray();
  return reverseMovementsWithin(
    movements.filter((movement) => movement.type === "Sale" || movement.type === "ServiceConsumption"),
    reason,
  );
}

export async function reverseStockForOrder(
  orderId: string,
  reason = "Order cancelled",
): Promise<ReversalSummary> {
  return laundryDb.transaction(
    "rw",
    [laundryDb.items, laundryDb.stockMovements],
    async () => reverseStockForOrderWithin(orderId, reason),
  );
}

export async function reverseStockForLine(
  lineId: string,
  reason = "Line cancelled",
): Promise<ReversalSummary> {
  return laundryDb.transaction(
    "rw",
    [laundryDb.items, laundryDb.stockMovements],
    async () => reverseStockForLineWithin(lineId, reason),
  );
}

export async function wastage(input: AdjustmentInput & { reason: string }): Promise<Item> {
  await assertPermission("inventory.manage");
  if (!Number.isFinite(input.quantity) || input.quantity === 0) {
    throw new Error("Wastage quantity must be non-zero.");
  }
  const quantity = -Math.abs(input.quantity);
  return laundryDb.transaction("rw", laundryDb.items, laundryDb.stockMovements, async () => {
    const item = await laundryDb.items.get(input.itemId);
    if (!item || item.deletedAt !== null) throw new Error("This item no longer exists.");
    const now = new Date().toISOString();
    const nextStock = item.stockQuantity + quantity;
    const updated: Item = { ...item, stockQuantity: nextStock, updatedAt: now };
    await laundryDb.items.put(updated);
    await laundryDb.stockMovements.add({
      id: newId(ID_PREFIX.stockMovement),
      itemId: item.id,
      type: "Wastage",
      quantity,
      allowNegativeOverride: nextStock < 0,
      note: input.note.trim() === "" ? null : input.note.trim(),
      reason: input.reason,
      createdAt: now,
    });
    return updated;
  });
}

export function suggestedReorderQuantity(item: Item, available: number): number {
  if (item.reorderLevel === null) return 0;
  if (available > item.reorderLevel) return 0;
  return Math.max(1, Math.ceil(item.reorderLevel - available));
}

async function findExistingMovement(
  sourceLineId: string,
  type: StockMovementType,
): Promise<StockMovement | undefined> {
  const list = await laundryDb.stockMovements
    .where("[sourceLineId+type]")
    .equals([sourceLineId, type])
    .toArray();
  if (list.length === 0) return undefined;
  const reversed = await reversedIds();
  return list.find((movement) => !reversed.has(movement.id));
}

export async function completeServiceLine(lineId: string): Promise<void> {
  await laundryDb.transaction(
    "rw",
    [
      laundryDb.orders,
      laundryDb.orderLines,
      laundryDb.orderLineConsumables,
      laundryDb.serviceConsumables,
      laundryDb.items,
      laundryDb.stockMovements,
    ],
    async () => {
      const line = await laundryDb.orderLines.get(lineId);
      if (!line || line.deletedAt !== null) {
        throw new Error("This line no longer exists.");
      }
      if (line.lineType !== "Service" || !line.serviceId) {
        throw new Error("Only service lines post consumption.");
      }
      const order = await laundryDb.orders.get(line.orderId);
      if (!order || order.deletedAt !== null) {
        throw new Error("This order no longer exists.");
      }
      if (order.status !== "Confirmed") {
        throw new Error("Line progress is only available on confirmed orders.");
      }

      const now = new Date().toISOString();
      const existing = await findExistingMovement(line.id, "ServiceConsumption");
      if (line.consumptionPostedAt !== null || existing) {
        if (line.status !== "Ready" && line.status !== "Claimed") {
          await laundryDb.orderLines.put({
            ...line,
            status: "Ready",
            readyAt: line.readyAt ?? now,
            updatedAt: now,
          });
        }
        return;
      }

      const snapshotRows = await laundryDb.orderLineConsumables
        .where("orderLineId")
        .equals(line.id)
        .toArray();
      const usesSnapshot = line.consumablesSnapshotAt != null || snapshotRows.length > 0;
      const recipe = usesSnapshot
        ? snapshotRows.map((row) => ({
            serviceId: line.serviceId as string,
            itemId: row.itemId,
            quantity: row.quantity,
          }))
        : await laundryDb.serviceConsumables
            .where("serviceId")
            .equals(line.serviceId)
            .toArray();

      if (recipe.length === 0) {
        await laundryDb.orderLines.put({
          ...line,
          status: "Ready",
          readyAt: line.readyAt ?? now,
          updatedAt: now,
        });
        await laundryDb.orders.put({ ...order, updatedAt: now });
        return;
      }

      const [orders, allLines, allConsumables, allLineConsumables] = await Promise.all([
        laundryDb.orders.toArray(),
        laundryDb.orderLines.toArray(),
        laundryDb.serviceConsumables.toArray(),
        laundryDb.orderLineConsumables.toArray(),
      ]);
      const reserved = computeReservedMap({
        orders,
        lines: allLines,
        consumables: allConsumables,
        lineConsumables: allLineConsumables,
      });

      const required = new Map<string, number>();
      for (const consumable of recipe) {
        required.set(
          consumable.itemId,
          (required.get(consumable.itemId) ?? 0) + consumable.quantity * line.count,
        );
      }

      const overrideUsed = new Map<string, boolean>();
      for (const itemId of required.keys()) {
        const item = await laundryDb.items.get(itemId);
        if (!item) {
          throw new Error("A recipe item no longer exists.");
        }
        const reservedQuantity = reserved.get(itemId) ?? 0;
        if (!order.allowNegativeStock && item.stockQuantity < reservedQuantity) {
          throw new Error(
            `${item.name} is short: on hand ${item.stockQuantity} ${item.unit}, reserved ${reservedQuantity} ${item.unit}.`,
          );
        }
        overrideUsed.set(itemId, order.allowNegativeStock && item.stockQuantity < reservedQuantity);
      }

      for (const [itemId, quantity] of required) {
        const item = await laundryDb.items.get(itemId);
        if (!item) continue;
        await laundryDb.items.put({
          ...item,
          stockQuantity: item.stockQuantity - quantity,
          updatedAt: now,
        });
        await laundryDb.stockMovements.add({
          id: newId(ID_PREFIX.stockMovement),
          itemId,
          orderId: order.id,
          sourceLineId: line.id,
          type: "ServiceConsumption",
          quantity: -quantity,
          allowNegativeOverride: overrideUsed.get(itemId) ?? false,
          note: null,
          createdAt: now,
        });
      }

      await laundryDb.orderLines.put({
        ...line,
        status: "Ready",
        readyAt: line.readyAt ?? now,
        consumptionPostedAt: now,
        updatedAt: now,
      });
      await laundryDb.orders.put({ ...order, updatedAt: now });
    },
  );
}

export async function postItemSaleWithin(
  line: OrderLine,
  order: Order,
  now: string,
): Promise<boolean> {
  if (line.lineType !== "Item" || !line.itemId) return false;

  const existing = await findExistingMovement(line.id, "Sale");
  if (existing) return false;

  const item = await laundryDb.items.get(line.itemId);
  if (!item || item.deletedAt !== null) {
    throw new Error("This item no longer exists.");
  }

  const overrideUsed = order.allowNegativeStock && item.stockQuantity < line.count;
  if (!order.allowNegativeStock && item.stockQuantity < line.count) {
    throw new Error(
      `${item.name} is short: need ${line.count} ${item.unit}, on hand ${item.stockQuantity} ${item.unit}.`,
    );
  }

  await laundryDb.items.put({
    ...item,
    stockQuantity: item.stockQuantity - line.count,
    updatedAt: now,
  });
  await laundryDb.stockMovements.add({
    id: newId(ID_PREFIX.stockMovement),
    itemId: item.id,
    orderId: order.id,
    sourceLineId: line.id,
    type: "Sale",
    quantity: -line.count,
    allowNegativeOverride: overrideUsed,
    note: null,
    createdAt: now,
  });
  return true;
}
