import Dexie, { type EntityTable } from "dexie";
import { SCHEMA, SCHEMA_VERSION } from "./schema";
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
  Payment,
  Refund,
  Service,
  ServiceConsumable,
  StockMovement,
} from "./types";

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

  constructor() {
    super("laundry");
    this.version(SCHEMA_VERSION).stores(SCHEMA);
  }
}

export const laundryDb = new LaundryDB();
