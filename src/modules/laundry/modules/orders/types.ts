import type {
  AppliedDiscount,
  Customer,
  Discount,
  Order,
  OrderLine,
  OrderLineStatus,
  OrderStatus,
  Payment,
  Refund,
} from "../../db/types";

export type OrderFilters = {
  search: string;
  status: OrderStatus | null;
};

export type OrderHeaderInput = {
  customerId?: string;
  shippingFeeMinor?: number;
  allowNegativeStock?: boolean;
  notes?: string;
};

export type LineInput = {
  lineType: "Service" | "Item" | "Custom";
  serviceId?: string;
  itemId?: string;
  description?: string;
  unitPriceMinor?: number;
  count: number;
  taxRate: number;
  consumables?: LineConsumableInput[];
};

export type LineConsumableInput = {
  itemId: string;
  quantity: number;
};

export type LineUpdateInput = {
  count?: number;
  taxRate?: number;
};

export type OrderListRow = {
  order: Order;
  customerName: string;
  paidTotal: number;
  refundedTotal: number;
  outstanding: number;
};

export type OrderDetailBundle = {
  order: Order;
  customer: Customer | null;
  lines: OrderLine[];
  appliedDiscounts: AppliedDiscount[];
  discounts: Discount[];
  payments: Payment[];
  refunds: Refund[];
};

export type LineTransition = OrderLineStatus;

export const ORDER_STATUSES: readonly OrderStatus[] = [
  "Draft",
  "Pending",
  "Confirmed",
  "Fulfilled",
  "Cancelled",
  "Refunded",
];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  Draft: "Draft",
  Pending: "Pending",
  Confirmed: "Confirmed",
  Fulfilled: "Fulfilled",
  Cancelled: "Cancelled",
  Refunded: "Refunded",
};

export const ORDER_STATUS_OPTIONS = ORDER_STATUSES.map((status) => ({
  value: status,
  label: ORDER_STATUS_LABEL[status],
}));

export const LINE_STATUS_LABEL: Record<OrderLineStatus, string> = {
  Received: "Received",
  InProgress: "In progress",
  Ready: "Ready",
  Delivered: "Delivered",
  Cancelled: "Cancelled",
};

export const LINE_STATUS_OPTIONS = (
  ["Received", "InProgress", "Ready", "Delivered", "Cancelled"] as const
).map((status) => ({ value: status, label: LINE_STATUS_LABEL[status] }));

export const LINE_TYPE_LABEL: Record<LineInput["lineType"], string> = {
  Service: "Service",
  Item: "Item",
  Custom: "Custom",
};

export function nextLineStatus(
  lineType: OrderLine["lineType"],
  status: OrderLineStatus,
): OrderLineStatus | null {
  if (status === "Cancelled" || status === "Delivered") return null;
  if (lineType === "Item" && status === "Received") return "Delivered";
  if (status === "Received") return "InProgress";
  if (status === "InProgress") return "Ready";
  if (status === "Ready") return "Delivered";
  return null;
}
