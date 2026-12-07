export const STORE = {
  customers: "customers",
  customerContacts: "customerContacts",
  services: "services",
  serviceConsumables: "serviceConsumables",
  items: "items",
  orders: "orders",
  orderLines: "orderLines",
  discounts: "discounts",
  discountServices: "discountServices",
  discountItems: "discountItems",
  appliedDiscounts: "appliedDiscounts",
  payments: "payments",
  refunds: "refunds",
  stockMovements: "stockMovements",
} as const;

export type StoreName = (typeof STORE)[keyof typeof STORE];
