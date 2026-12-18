export const SCHEMA_VERSION = 5;

export const SCHEMA_V2: Record<string, string> = {
  customers: "id, createdAt",
  customerContacts: "id, customerId",
  customerAddresses: "id, customerId",
  services: "id, &skuKey, isActive, name",
  serviceConsumables: "id, serviceId, itemId, &[serviceId+itemId]",
  items: "id, &skuKey, isActive, name",
  orders: "id, &orderNumber, customerId, status, createdAt, [status+createdAt]",
  orderLines: "id, orderId, status, serviceId, itemId, [orderId+status]",
  orderLineConsumables: "id, orderLineId, itemId, &[orderLineId+itemId]",
  orderEvents: "id, orderId, createdAt, [orderId+createdAt]",
  employees: "id, isActive, name",
  orderEmployees: "id, orderId, employeeId, &[orderId+employeeId]",
  discounts: "id, &codeKey, isActive, appliesTo, [isActive+appliesTo]",
  discountServices: "id, discountId, serviceId, &[discountId+serviceId]",
  discountItems: "id, discountId, itemId, &[discountId+itemId]",
  appliedDiscounts: "id, discountId, orderId, orderLineId",
  payments: "id, orderId, status, createdAt",
  refunds: "id, paymentId, orderId, status",
  stockMovements:
    "id, itemId, type, orderId, sourceLineId, createdAt, [itemId+createdAt], [sourceLineId+type]",
};

export const SCHEMA_V3: Record<string, string> = {
  ...SCHEMA_V2,
  tags: "id, nameKey, name, deletedAt",
  orderTags: "id, orderId, tagId, &[orderId+tagId], [tagId+orderId]",
  orderNotes: "id, orderId, createdAt, [orderId+createdAt]",
};

export const SCHEMA_V4: Record<string, string> = {
  customers: "id, createdAt, deletedAt",
  customerContacts: "id, customerId",
  customerAddresses: "id, customerId",
  services: "id, &skuKey, isActive, name, categoryId, deletedAt",
  serviceConsumables: "id, serviceId, itemId, &[serviceId+itemId]",
  items: "id, &skuKey, isActive, name, categoryId, deletedAt",
  orders:
    "id, &orderNumber, &trackingToken, customerId, status, createdAt, [status+createdAt], deletedAt",
  orderLines:
    "id, orderId, status, serviceId, itemId, [orderId+status], deletedAt",
  orderLineConsumables: "id, orderLineId, itemId, &[orderLineId+itemId]",
  orderEvents:
    "id, orderId, orderLineId, createdAt, actorId, [orderId+createdAt], [orderId+orderLineId]",
  employees: "id, isActive, name, deletedAt",
  orderEmployees: "id, orderId, employeeId, &[orderId+employeeId]",
  discounts:
    "id, &codeKey, isActive, appliesTo, isAutomatic, [isActive+appliesTo], deletedAt",
  discountServices: "id, discountId, serviceId, &[discountId+serviceId]",
  discountItems: "id, discountId, itemId, &[discountId+itemId]",
  appliedDiscounts: "id, discountId, orderId, orderLineId",
  payments: "id, orderId, status, createdAt, paidAt, method",
  refunds: "id, paymentId, orderId, status",
  stockMovements:
    "id, itemId, type, orderId, sourceLineId, createdAt, correctionOfMovementId, [itemId+createdAt], [sourceLineId+type]",
  tags: "id, nameKey, name, deletedAt",
  orderTags: "id, orderId, tagId, &[orderId+tagId], [tagId+orderId]",
  orderNotes: "id, orderId, createdAt, [orderId+createdAt]",
  settings: "id",
  roles: "id, &nameKey, isSuperAdmin, deletedAt",
  users: "id, &usernameKey, roleId, isActive, deletedAt",
  activityLog:
    "id, module, entityType, entityId, actorId, createdAt, [actorId+createdAt], [module+createdAt]",
  categories: "id, &nameKey, kind, deletedAt",
  orderLineEmployees:
    "id, orderLineId, employeeId, &[orderLineId+employeeId], [employeeId+orderLineId]",
  machines: "id, &codeKey, type, status, deletedAt",
  machineMaintenanceLogs: "id, machineId, performedAt",
  orderMachines: "id, orderId, machineId, releasedAt, [machineId+releasedAt]",
  garments:
    "id, &tagCode, orderId, orderLineId, status, deletedAt, [orderId+status]",
  garmentIssues: "id, garmentId, orderId, orderLineId, type, status, createdAt",
  loyaltyTransactions:
    "id, customerId, type, orderId, paymentId, createdAt, [customerId+createdAt]",
  prepaidPackages: "id, &nameKey, isActive, deletedAt",
  customerPackages: "id, customerId, packageId, status, expiresAt, [customerId+status]",
  subscriptionPlans: "id, &nameKey, isActive, deletedAt",
  customerSubscriptions:
    "id, customerId, planId, status, nextBillingAt, [status+nextBillingAt], deletedAt",
  subscriptionBillings: "id, subscriptionId, customerId, status, createdAt, [status+createdAt]",
  suppliers: "id, &nameKey, isActive, deletedAt",
  purchaseOrders:
    "id, &poNumber, supplierId, status, createdAt, [status+createdAt], deletedAt",
  purchaseOrderLines: "id, purchaseOrderId, itemId",
  stockCounts: "id, &countNumber, status, createdAt",
  stockCountLines: "id, stockCountId, itemId",
  expenses: "id, expenseAt, category, method, deletedAt, [method+expenseAt]",
  cashDrawerSessions: "id, status, openedAt",
  cashMovements: "id, sessionId, type, createdAt",
  discountOverrides: "id, orderId, discountId, createdAt",
};

export const SCHEMA: Record<string, string> = {
  ...SCHEMA_V4,
  users: "id, &usernameKey, roleId, employeeId, isActive, deletedAt",
};
