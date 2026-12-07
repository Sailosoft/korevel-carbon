import Dexie, { type EntityTable } from "dexie";
import { SCHEMA, SCHEMA_VERSION } from "./schema";
import type {
  AppliedDiscount,
  Customer,
  CustomerContact,
  Discount,
  DiscountItem,
  DiscountService,
  Item,
  Order,
  OrderLine,
  Payment,
  Refund,
  Service,
  ServiceConsumable,
  StockMovement,
} from "./types";

export class LaundryDB extends Dexie {
  customers!: EntityTable<Customer, "id">;
  customerContacts!: EntityTable<CustomerContact, "id">;
  services!: EntityTable<Service, "id">;
  serviceConsumables!: EntityTable<ServiceConsumable, "id">;
  items!: EntityTable<Item, "id">;
  orders!: EntityTable<Order, "id">;
  orderLines!: EntityTable<OrderLine, "id">;
  discounts!: EntityTable<Discount, "id">;
  discountServices!: EntityTable<DiscountService, "id">;
  discountItems!: EntityTable<DiscountItem, "id">;
  appliedDiscounts!: EntityTable<AppliedDiscount, "id">;
  payments!: EntityTable<Payment, "id">;
  refunds!: EntityTable<Refund, "id">;
  stockMovements!: EntityTable<StockMovement, "id">;

  constructor() {
    super("laundry");
    this.version(SCHEMA_VERSION).stores(SCHEMA);
  }
}

export const laundryDb = new LaundryDB();
