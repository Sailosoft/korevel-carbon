export type OrderStatus =
  | "Draft"
  | "Pending"
  | "Confirmed"
  | "Fulfilled"
  | "Cancelled"
  | "Refunded";

export type OrderLineType = "Service" | "Item" | "Custom";

export type OrderLineStatus = "Received" | "InProgress" | "Ready" | "Claimed" | "Cancelled";

export type ItemUnit = "ml" | "l" | "g" | "kg" | "pcs";

export type DiscountType = "Percentage" | "FixedAmount";

export type DiscountScope = "Order" | "OrderLine" | "Service" | "Item";

export type PaymentMethod =
  | "Cash"
  | "Card"
  | "BankTransfer"
  | "EWallet"
  | "StoreCredit"
  | "Loyalty";

export type PaymentStatus =
  | "Pending"
  | "Authorized"
  | "Paid"
  | "Failed"
  | "PartiallyRefunded"
  | "Refunded"
  | "Voided";

export type RefundStatus = "Requested" | "Approved" | "Completed" | "Rejected";

export type StockMovementType =
  | "Reservation"
  | "Release"
  | "ServiceConsumption"
  | "ServiceConsumptionReversal"
  | "Sale"
  | "SaleReversal"
  | "Adjustment"
  | "Restock"
  | "Wastage"
  | "CycleCount"
  | "PurchaseReceipt";

export type DiscountSource = "Manual" | "Code" | "Automatic";

export interface Customer {
  id: string;
  name: string;
  email?: string | null;
  notes?: string | null;
  loyaltyPoints?: number;
  creditBalance?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface CustomerContact {
  id: string;
  customerId: string;
  contactNumber: string;
  isMain: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerAddress {
  id: string;
  customerId: string;
  label: string;
  line1: string;
  line2: string | null;
  city: string;
  region: string | null;
  postalCode: string | null;
  notes: string | null;
  isPrimary: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Employee {
  id: string;
  name: string;
  role: string | null;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface OrderEmployee {
  id: string;
  orderId: string;
  employeeId: string;
  createdAt: string;
}

export type OrderEventType =
  | "OrderCreated"
  | "OrderUpdated"
  | "OrderPlaced"
  | "OrderConfirmed"
  | "OrderFulfilled"
  | "OrderCancelled"
  | "OrderDuplicated"
  | "OrderReopened"
  | "LineAdded"
  | "LineUpdated"
  | "LineRemoved"
  | "LineStatusChanged"
  | "LineEmployeesAssigned"
  | "PaymentCollected"
  | "PaymentCaptured"
  | "PaymentVoided"
  | "RefundRequested"
  | "RefundApproved"
  | "RefundRejected"
  | "RefundIssued"
  | "RefundCompleted"
  | "DiscountApplied"
  | "DiscountRemoved"
  | "EmployeesAssigned"
  | "NoteAdded"
  | "NoteUpdated"
  | "NoteRemoved"
  | "TagsChanged"
  | "GarmentsUpdated"
  | "MachineAssigned"
  | "StockRestored"
  | "LoyaltyRedeemed";

export interface OrderEvent {
  id: string;
  orderId: string;
  orderLineId?: string | null;
  type: OrderEventType;
  message: string;
  actorId?: string | null;
  actorName?: string;
  metadata?: string | null;
  createdAt: string;
}

export interface OrderLineConsumable {
  id: string;
  orderLineId: string;
  itemId: string;
  quantity: number;
  createdAt: string;
  updatedAt: string;
}

export interface Service {
  id: string;
  sku?: string;
  skuKey?: string;
  name: string;
  description: string;
  value: number;
  currency: string;
  categoryId?: string | null;
  cost?: number;
  estimatedMinutes: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface ServiceConsumable {
  id: string;
  serviceId: string;
  itemId: string;
  quantity: number;
  createdAt: string;
  updatedAt: string;
}

export interface Item {
  id: string;
  sku?: string;
  skuKey?: string;
  name: string;
  description: string;
  unit: ItemUnit;
  value: number;
  currency: string;
  categoryId?: string | null;
  cost?: number;
  defaultSupplierId?: string | null;
  stockQuantity: number;
  reorderLevel: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  status: OrderStatus;
  currency: string;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  shippingFee: number;
  total: number;
  allowNegativeStock: boolean;
  dueAt?: string | null;
  estimatedMinutesTotal?: number | null;
  trackingToken?: string;
  sourceOrderId?: string | null;
  loyaltyAwardedAt?: string | null;
  suppressedAutoDiscountIds?: string[];
  confirmedAt: string | null;
  fulfilledAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface OrderNote {
  id: string;
  orderId: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface Tag {
  id: string;
  name: string;
  nameKey: string;
  color: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface OrderTag {
  id: string;
  orderId: string;
  tagId: string;
  createdAt: string;
}

export interface OrderLine {
  id: string;
  orderId: string;
  lineType: OrderLineType;
  serviceId?: string;
  itemId?: string;
  description: string;
  count: number;
  unitPriceSnapshot: number;
  unitCostSnapshot?: number;
  estimatedMinutesSnapshot?: number | null;
  startedAt?: string | null;
  readyAt?: string | null;
  claimedAt?: string | null;
  dueAt?: string | null;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
  currency: string;
  status: OrderLineStatus;
  consumptionPostedAt: string | null;
  consumablesSnapshotAt?: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Discount {
  id: string;
  code: string;
  codeKey?: string;
  name: string;
  type: DiscountType;
  amount: number | null;
  percentage: number | null;
  appliesTo: DiscountScope;
  validFrom: string;
  validTo: string;
  usageLimit: number | null;
  usedCount: number;
  isActive: boolean;
  isAutomatic?: boolean;
  stackable?: boolean;
  priority?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface DiscountService {
  id: string;
  discountId: string;
  serviceId: string;
}

export interface DiscountItem {
  id: string;
  discountId: string;
  itemId: string;
}

export interface AppliedDiscount {
  id: string;
  discountId: string;
  orderId?: string;
  orderLineId?: string;
  amount: number;
  currency: string;
  source?: DiscountSource;
  overrideReason?: string | null;
  appliedAt: string;
  createdAt: string;
}

export interface Payment {
  id: string;
  orderId: string;
  method: PaymentMethod;
  amount: number;
  currency: string;
  status: PaymentStatus;
  transactionReference: string | null;
  paidAt: string | null;
  isDeposit?: boolean;
  tenderedAmount?: number | null;
  changeAmount?: number | null;
  voidedAt?: string | null;
  voidReason?: string | null;
  redeemedPoints?: number | null;
  creditAllocations?: { customerPackageId: string; amountMinor: number }[] | null;
  createdAt: string;
  updatedAt: string;
}

export interface Refund {
  id: string;
  paymentId: string;
  orderId: string;
  amount: number;
  reason: string | null;
  status: RefundStatus;
  refundedAt: string | null;
  requestedByActorId?: string | null;
  requestedByName?: string | null;
  requestedAt?: string | null;
  approvedByActorId?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  rejectedByActorId?: string | null;
  rejectedByName?: string | null;
  rejectedAt?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  itemId: string;
  orderId?: string;
  sourceLineId?: string;
  type: StockMovementType;
  quantity: number;
  allowNegativeOverride: boolean;
  note: string | null;
  reason?: string | null;
  correctionOfMovementId?: string | null;
  unitCost?: number | null;
  createdAt: string;
}

export interface AppSettings {
  id: string;
  storeName: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  region: string;
  postalCode: string;
  phone: string;
  email: string;
  taxLabel: string;
  taxId: string;
  defaultTaxRate: number;
  orderNumber: {
    prefix: string;
    includeDate: boolean;
    dateFormat: "YYYYMMDD" | "YYYYMM" | "YYYY";
    padding: number;
    reset: "Daily" | "Monthly" | "Yearly" | "Never";
  };
  receiptFooter: string;
  slipFooter: string;
  invoiceFooter: string;
  loyalty: {
    enabled: boolean;
    earnMinorPerPoint: number;
    pointValueMinor: number;
    minRedeemPoints: number;
  };
  updatedAt: string;
}

export type PermissionKey =
  | "dashboard.view"
  | "orders.view"
  | "orders.manage"
  | "orders.cancel"
  | "orders.reopen"
  | "fulfillment.view"
  | "fulfillment.manage"
  | "customers.view"
  | "customers.manage"
  | "catalog.view"
  | "catalog.manage"
  | "inventory.view"
  | "inventory.manage"
  | "inventory.count"
  | "inventory.purchase"
  | "discounts.view"
  | "discounts.manage"
  | "payments.view"
  | "payments.collect"
  | "payments.void"
  | "payments.refund.request"
  | "payments.refund.approve"
  | "finance.view"
  | "finance.expenses"
  | "finance.drawer"
  | "employees.view"
  | "employees.manage"
  | "machines.view"
  | "machines.manage"
  | "loyalty.view"
  | "loyalty.manage"
  | "reports.view"
  | "reports.export"
  | "settings.view"
  | "settings.manage"
  | "users.view"
  | "users.manage"
  | "audit.view"
  | "trash.view"
  | "trash.manage";

export interface Role {
  id: string;
  name: string;
  nameKey: string;
  description: string;
  permissions: PermissionKey[];
  isSuperAdmin: boolean;
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface User {
  id: string;
  username: string;
  usernameKey: string;
  displayName: string;
  roleId: string;
  employeeId: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface ActivityLog {
  id: string;
  module: string;
  entityType: string;
  entityId: string | null;
  action: string;
  summary: string;
  metadata?: string | null;
  actorId: string | null;
  actorName: string;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  nameKey?: string;
  kind: "Service" | "Item" | "Both";
  description: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface OrderLineEmployee {
  id: string;
  orderLineId: string;
  employeeId: string;
  createdAt: string;
}

export interface Machine {
  id: string;
  name: string;
  code: string;
  codeKey?: string;
  type: "Washer" | "Dryer" | "Press" | "Other";
  capacityLabel: string;
  status: "Available" | "Maintenance" | "Retired";
  lastMaintenanceAt: string | null;
  nextMaintenanceAt: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface MachineMaintenanceLog {
  id: string;
  machineId: string;
  type: "Preventive" | "Repair" | "Inspection";
  notes: string;
  costMinor: number;
  performedAt: string;
  performedByActorId: string | null;
  performedByActorName: string;
  nextDueAt: string | null;
  createdAt: string;
}

export interface OrderMachine {
  id: string;
  orderId: string;
  machineId: string;
  assignedAt: string;
  releasedAt: string | null;
}

export interface Garment {
  id: string;
  orderId: string;
  orderLineId: string;
  tagCode: string;
  description: string;
  color: string;
  brand: string;
  size: string;
  material: string;
  conditionNotes: string;
  defectNotes: string;
  stainNotes: string;
  careNotes: string;
  status: OrderLineStatus;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface GarmentIssue {
  id: string;
  garmentId: string;
  orderId: string;
  orderLineId: string;
  type: "Defect" | "Stain" | "Damage" | "Missing" | "Other";
  note: string;
  status: "Open" | "Resolved";
  visibleToCustomer: boolean;
  reportedByActorId: string | null;
  reportedByActorName: string;
  createdAt: string;
  resolvedAt: string | null;
  resolvedByActorName: string | null;
}

export interface LoyaltyTransaction {
  id: string;
  customerId: string;
  type: "Earn" | "Redeem" | "Adjust" | "Reverse";
  points: number;
  orderId: string | null;
  paymentId: string | null;
  note: string;
  actorId: string | null;
  actorName: string;
  createdAt: string;
}

export interface PrepaidPackage {
  id: string;
  name: string;
  nameKey?: string;
  description: string;
  priceMinor: number;
  creditMinor: number;
  bonusMinor: number;
  validityDays: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface CustomerPackage {
  id: string;
  customerId: string;
  packageId: string | null;
  name: string;
  originalCreditMinor: number;
  remainingCreditMinor: number;
  purchasedAt: string;
  expiresAt: string | null;
  status: "Active" | "Exhausted" | "Expired" | "Voided";
  paidAmountMinor: number;
  paidMethod: PaymentMethod | null;
  source: "Purchase" | "Subscription" | "Adjustment";
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  nameKey?: string;
  description: string;
  priceMinor: number;
  creditMinor: number;
  interval: "Weekly" | "Monthly" | "Quarterly";
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface CustomerSubscription {
  id: string;
  customerId: string;
  planId: string;
  status: "Active" | "Paused" | "Cancelled";
  startedAt: string;
  nextBillingAt: string;
  lastBilledAt: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface SubscriptionBilling {
  id: string;
  subscriptionId: string;
  customerId: string;
  periodStart: string;
  periodEnd: string;
  amountMinor: number;
  creditMinor: number;
  status: "Billed" | "Paid" | "Voided";
  paidMethod: PaymentMethod | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  nameKey?: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  status: "Draft" | "Ordered" | "PartiallyReceived" | "Received" | "Cancelled";
  orderedAt: string | null;
  expectedAt: string | null;
  receivedAt: string | null;
  notes: string;
  subtotal: number;
  total: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface PurchaseOrderLine {
  id: string;
  purchaseOrderId: string;
  itemId: string;
  quantity: number;
  receivedQuantity: number;
  unitCost: number;
  lineTotal: number;
}

export interface StockCount {
  id: string;
  countNumber: string;
  status: "Draft" | "Counting" | "Posted" | "Cancelled";
  scope: "All" | "Category" | "Selected";
  categoryId: string | null;
  notes: string;
  startedAt: string;
  postedAt: string | null;
  postedByActorName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StockCountLine {
  id: string;
  stockCountId: string;
  itemId: string;
  systemQuantity: number;
  countedQuantity: number | null;
  variance: number;
  note: string;
}

export interface Expense {
  id: string;
  expenseAt: string;
  category: string;
  description: string;
  amountMinor: number;
  method: "Cash" | "Card" | "BankTransfer" | "EWallet";
  reference: string;
  vendor: string;
  notes: string;
  createdByActorId: string | null;
  createdByActorName: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface CashDrawerSnapshot {
  paymentsByMethod: Record<string, number>;
  refundsByMethod: Record<string, number>;
  cashRefundsMinor: number;
  cashExpensesMinor: number;
  packageCashMinor: number;
  subscriptionCashMinor: number;
  manualCashNetMinor: number;
  expectedCashMinor: number;
  countedCashMinor: number;
  varianceMinor: number;
  salesTotalMinor: number;
  taxTotalMinor: number;
  orderCount: number;
}

export interface CashDrawerSession {
  id: string;
  status: "Open" | "Closed";
  openedAt: string;
  openedByActorId: string | null;
  openedByActorName: string;
  openingFloatMinor: number;
  closedAt: string | null;
  closedByActorId: string | null;
  closedByActorName: string | null;
  countedCashMinor: number | null;
  expectedCashMinor: number | null;
  varianceMinor: number | null;
  notes: string;
  summary: CashDrawerSnapshot | null;
  createdAt: string;
  updatedAt: string;
}

export interface CashMovement {
  id: string;
  sessionId: string;
  type: "CashIn" | "CashOut";
  amountMinor: number;
  reason: string;
  actorId: string | null;
  actorName: string;
  createdAt: string;
}

export interface DiscountOverride {
  id: string;
  orderId: string;
  discountId: string;
  action: "Applied" | "Replaced" | "Removed";
  reason: string;
  actorId: string | null;
  actorName: string;
  createdAt: string;
}
