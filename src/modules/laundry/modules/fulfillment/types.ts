import type { Employee, Order, OrderLine, OrderLineStatus, Tag } from "../../db/types";
import { createDateRange, type DateRangeValue } from "../../lib/dateRange";

export type FulfillmentRow = {
  order: Order;
  line: OrderLine;
  customerName: string;
  employees: Employee[];
  tags: Tag[];
  garmentTotal: number;
  garmentReady: number;
};

export type FulfillmentFilters = {
  search: string;
  statuses: OrderLineStatus[];
  customerId: string | null;
  employeeIds: string[];
  tagIds: string[];
  date: DateRangeValue;
  unassignedOnly: boolean;
  overdueOnly: boolean;
};

export function createDefaultFulfillmentFilters(): FulfillmentFilters {
  return {
    search: "",
    statuses: [],
    customerId: null,
    employeeIds: [],
    tagIds: [],
    date: createDateRange(),
    unassignedOnly: false,
    overdueOnly: false,
  };
}

export const FULFILLMENT_STATUSES: readonly OrderLineStatus[] = [
  "Received",
  "InProgress",
  "Ready",
];
