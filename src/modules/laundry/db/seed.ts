import { laundryDb } from "./database";
import { ensureBaseline } from "./baseline";
import {
  SEED_APPLIED_DISCOUNTS,
  SEED_CUSTOMER_ADDRESSES,
  SEED_CUSTOMER_CONTACTS,
  SEED_CUSTOMERS,
  SEED_DISCOUNT_ITEMS,
  SEED_DISCOUNT_SERVICES,
  SEED_DISCOUNTS,
  SEED_EMPLOYEES,
  SEED_ITEMS,
  SEED_ORDER_EMPLOYEES,
  SEED_ORDER_LINES,
  SEED_ORDER_NOTES,
  SEED_ORDER_TAGS,
  SEED_ORDERS,
  SEED_PAYMENTS,
  SEED_REFUNDS,
  SEED_SERVICE_CONSUMABLES,
  SEED_SERVICES,
  SEED_STOCK_MOVEMENTS,
  SEED_TAGS,
} from "./seedData";

let seedInFlight: Promise<void> | null = null;

/**
 * Seeds the demo dataset exactly once. Concurrent callers (multiple mounts,
 * StrictMode) share the same promise; failures allow a retry.
 */
export function seedIfEmpty(): Promise<void> {
  if (!seedInFlight) {
    seedInFlight = runSeed().catch((error) => {
      seedInFlight = null;
      throw error;
    });
  }
  return seedInFlight;
}

async function runSeed(): Promise<void> {
  await laundryDb.open();
  const [customerCount, serviceCount, itemCount, orderCount] = await Promise.all([
    laundryDb.customers.count(),
    laundryDb.services.count(),
    laundryDb.items.count(),
    laundryDb.orders.count(),
  ]);
  if (customerCount === 0 && serviceCount === 0 && itemCount === 0 && orderCount === 0) {
    await laundryDb.transaction(
      "rw",
      [
        laundryDb.customers,
        laundryDb.customerContacts,
        laundryDb.customerAddresses,
        laundryDb.services,
        laundryDb.serviceConsumables,
        laundryDb.items,
        laundryDb.employees,
        laundryDb.orderEmployees,
        laundryDb.orders,
        laundryDb.orderLines,
        laundryDb.discounts,
        laundryDb.discountServices,
        laundryDb.discountItems,
        laundryDb.appliedDiscounts,
        laundryDb.payments,
        laundryDb.refunds,
        laundryDb.stockMovements,
        laundryDb.tags,
        laundryDb.orderTags,
        laundryDb.orderNotes,
      ],
      async () => {
        await laundryDb.customers.bulkPut(SEED_CUSTOMERS);
        await laundryDb.customerContacts.bulkPut(SEED_CUSTOMER_CONTACTS);
        await laundryDb.customerAddresses.bulkPut(SEED_CUSTOMER_ADDRESSES);
        await laundryDb.services.bulkPut(SEED_SERVICES);
        await laundryDb.serviceConsumables.bulkPut(SEED_SERVICE_CONSUMABLES);
        await laundryDb.items.bulkPut(SEED_ITEMS);
        await laundryDb.employees.bulkPut(SEED_EMPLOYEES);
        await laundryDb.orderEmployees.bulkPut(SEED_ORDER_EMPLOYEES);
        await laundryDb.discounts.bulkPut(SEED_DISCOUNTS);
        await laundryDb.discountServices.bulkPut(SEED_DISCOUNT_SERVICES);
        await laundryDb.discountItems.bulkPut(SEED_DISCOUNT_ITEMS);
        await laundryDb.orders.bulkPut(SEED_ORDERS);
        await laundryDb.orderLines.bulkPut(SEED_ORDER_LINES);
        await laundryDb.appliedDiscounts.bulkPut(SEED_APPLIED_DISCOUNTS);
        await laundryDb.payments.bulkPut(SEED_PAYMENTS);
        await laundryDb.refunds.bulkPut(SEED_REFUNDS);
        await laundryDb.stockMovements.bulkPut(SEED_STOCK_MOVEMENTS);
        await laundryDb.tags.bulkPut(SEED_TAGS);
        await laundryDb.orderTags.bulkPut(SEED_ORDER_TAGS);
        await laundryDb.orderNotes.bulkPut(SEED_ORDER_NOTES);
      },
    );
  }
  await ensureBaseline();
}
