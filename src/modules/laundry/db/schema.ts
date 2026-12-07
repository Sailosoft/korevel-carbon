import { STORE } from "./indexes";

export const SCHEMA_VERSION = 1;

export const SCHEMA: Record<keyof typeof STORE, string> = {
  [STORE.customers]: "id, createdAt",
  [STORE.customerContacts]: "id, customerId",
  [STORE.services]: "id, &skuKey, isActive, name",
  [STORE.serviceConsumables]: "id, serviceId, itemId, &[serviceId+itemId]",
  [STORE.items]: "id, &skuKey, isActive, name",
  [STORE.orders]: "id, &orderNumber, customerId, status, createdAt, [status+createdAt]",
  [STORE.orderLines]: "id, orderId, status, serviceId, itemId, [orderId+status]",
  [STORE.discounts]: "id, &codeKey, isActive, appliesTo, [isActive+appliesTo]",
  [STORE.discountServices]: "id, discountId, serviceId, &[discountId+serviceId]",
  [STORE.discountItems]: "id, discountId, itemId, &[discountId+itemId]",
  [STORE.appliedDiscounts]: "id, discountId, orderId, orderLineId",
  [STORE.payments]: "id, orderId, status, createdAt",
  [STORE.refunds]: "id, paymentId, orderId, status",
  [STORE.stockMovements]:
    "id, itemId, type, orderId, sourceLineId, createdAt, [itemId+createdAt], [sourceLineId+type]",
};
