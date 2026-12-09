import type { Employee, Order, OrderLine, OrderLineStatus } from "../../db/types";

export type FulfillmentRow = {
  order: Order;
  line: OrderLine;
  customerName: string;
  employees: Employee[];
};

export type FulfillmentFilters = {
  search: string;
  employeeId: string | null;
  status: OrderLineStatus | null;
};

export const FULFILLMENT_STATUSES: readonly OrderLineStatus[] = [
  "Received",
  "InProgress",
  "Ready",
];
