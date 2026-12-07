import type { OrderLineStatus, OrderStatus } from "../../../db/types";
import { StatusChip, type StatusTone } from "../../../shared/components/StatusChip";
import { LINE_STATUS_LABEL, ORDER_STATUS_LABEL } from "../types";

const ORDER_TONE: Record<OrderStatus, StatusTone> = {
  Draft: "neutral",
  Pending: "warning",
  Confirmed: "info",
  Fulfilled: "success",
  Cancelled: "error",
  Refunded: "primary",
};

const LINE_TONE: Record<OrderLineStatus, StatusTone> = {
  Received: "neutral",
  InProgress: "warning",
  Ready: "info",
  Delivered: "success",
  Cancelled: "error",
};

export function OrderStatusChip({ status }: { status: OrderStatus }) {
  return <StatusChip label={ORDER_STATUS_LABEL[status]} tone={ORDER_TONE[status]} variant="outlined" />;
}

export function LineStatusChip({ status }: { status: OrderLineStatus }) {
  return <StatusChip label={LINE_STATUS_LABEL[status]} tone={LINE_TONE[status]} variant="outlined" />;
}
