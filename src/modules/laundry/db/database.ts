import Dexie, { type EntityTable, type Transaction } from "dexie";
import { ID_PREFIX, newId } from "../lib/ids";
import { SCHEMA, SCHEMA_V2, SCHEMA_VERSION } from "./schema";
import type {
  AppliedDiscount,
  Customer,
  CustomerAddress,
  CustomerContact,
  Discount,
  DiscountItem,
  DiscountService,
  Employee,
  Item,
  Order,
  OrderEmployee,
  OrderEvent,
  OrderLine,
  OrderLineConsumable,
  OrderNote,
  OrderTag,
  OrderLineStatus,
  Payment,
  Refund,
  Service,
  ServiceConsumable,
  StockMovement,
  Tag,
} from "./types";

type LegacyOrder = Order & { notes?: string | null };
type LegacyOrderLine = Omit<OrderLine, "status"> & {
  status: OrderLineStatus | "Delivered";
};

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

  constructor() {
    super("laundry");
    this.version(2).stores(SCHEMA_V2);
    this.version(SCHEMA_VERSION).stores(SCHEMA).upgrade(migrateV2ToV3);
  }
}

export const laundryDb = new LaundryDB();
