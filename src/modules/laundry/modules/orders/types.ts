import type {
  AppliedDiscount,
  Customer,
  Discount,
  Employee,
  Order,
  OrderLine,
  OrderLineStatus,
  OrderStatus,
  Payment,
  Refund,
  Tag,
} from "../../db/types";
import { createDateRange, type DateRangeValue } from "../../lib/dateRange";

export type OrderPaymentState = "any" | "outstanding" | "paid";

export type OrderFilters = {
  search: string;
  statuses: OrderStatus[];
  customerId: string | null;
  employeeIds: string[];
  tagIds: string[];
  date: DateRangeValue;
  paymentState: OrderPaymentState;
};

export function createDefaultOrderFilters(): OrderFilters {
  return {
    search: "",
    statuses: [],
    customerId: null,
    employeeIds: [],
    tagIds: [],
    date: createDateRange(),
    paymentState: "any",
  };
}

export type OrderHeaderInput = {
  customerId?: string;
  shippingFeeMinor?: number;
  allowNegativeStock?: boolean;
};

export type LineInput = {
  lineType: "Service" | "Item" | "Custom";
  serviceId?: string;
  itemId?: string;
  description?: string;
  unitPriceMinor?: number;
  count: number;
  taxRate?: number;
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
  employees: Employee[];
  tags: Tag[];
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
  Claimed: "Claimed",
  Cancelled: "Cancelled",
};

export const LINE_STATUS_OPTIONS = (
  ["Received", "InProgress", "Ready", "Claimed", "Cancelled"] as const
).map((status) => ({ value: status, label: LINE_STATUS_LABEL[status] }));

export const LINE_TYPE_LABEL: Record<LineInput["lineType"], string> = {
  Service: "Service",
  Item: "Item",
  Custom: "Custom",
};

export function isFulfillableLine(line: Pick<OrderLine, "lineType">): boolean {
  return line.lineType === "Service";
}

export function nextLineStatus(
  lineType: OrderLine["lineType"],
  status: OrderLineStatus,
): OrderLineStatus | null {
  if (lineType !== "Service") return null;
  if (status === "Cancelled" || status === "Claimed") return null;
  if (status === "Received") return "InProgress";
  if (status === "InProgress") return "Ready";
  if (status === "Ready") return "Claimed";
  return null;
}
