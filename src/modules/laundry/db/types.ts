export type OrderStatus =
  | "Draft"
  | "Pending"
  | "Confirmed"
  | "Fulfilled"
  | "Cancelled"
  | "Refunded";

export type OrderLineType = "Service" | "Item" | "Custom";

export type OrderLineStatus = "Received" | "InProgress" | "Ready" | "Delivered" | "Cancelled";

export type ItemUnit = "ml" | "l" | "g" | "kg" | "pcs";

export type DiscountType = "Percentage" | "FixedAmount";

export type DiscountScope = "Order" | "OrderLine" | "Service" | "Item";

export type PaymentMethod = "Cash" | "Card" | "BankTransfer" | "EWallet";

export type PaymentStatus =
  | "Pending"
  | "Authorized"
  | "Paid"
  | "Failed"
  | "PartiallyRefunded"
  | "Refunded";

export type RefundStatus = "Requested" | "Approved" | "Completed" | "Rejected";

export type StockMovementType =
  | "Reservation"
  | "Release"
  | "ServiceConsumption"
  | "Sale"
  | "Adjustment"
  | "Restock";

export interface Customer {
  id: string;
  name: string;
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

export interface Service {
  id: string;
  sku?: string;
  skuKey?: string;
  name: string;
  description: string;
  value: number;
  currency: string;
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
  notes: string | null;
  confirmedAt: string | null;
  fulfilledAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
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
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
  currency: string;
  status: OrderLineStatus;
  consumptionPostedAt: string | null;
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
  createdAt: string;
}
