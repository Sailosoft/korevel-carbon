import { isWithinDateRange, resolveDateRange } from "../../../lib/dateRange";
import { isLineOverdue } from "../../../lib/eta";
import type { FulfillmentFilters, FulfillmentRow } from "../types";

export function filterFulfillmentRows(
  rows: FulfillmentRow[],
  filters: FulfillmentFilters,
): FulfillmentRow[] {
  const needle = filters.search.trim().toLowerCase();
  const range = resolveDateRange(filters.date);

  return rows.filter((row) => {
    if (filters.statuses.length > 0 && !filters.statuses.includes(row.line.status)) {
      return false;
    }
    if (filters.customerId !== null && row.order.customerId !== filters.customerId) {
      return false;
    }
    if (
      filters.employeeIds.length > 0 &&
      !row.employees.some((employee) => filters.employeeIds.includes(employee.id))
    ) {
      return false;
    }
    if (
      filters.tagIds.length > 0 &&
      !row.tags.some((tag) => filters.tagIds.includes(tag.id))
    ) {
      return false;
    }
    if (!isWithinDateRange(row.order.createdAt, range)) return false;
    if (filters.unassignedOnly && row.employees.length > 0) return false;
    if (filters.overdueOnly && !isLineOverdue(row.line)) return false;

    if (needle === "") return true;
    return [row.order.orderNumber, row.customerName, row.line.description].some((value) =>
      value.toLowerCase().includes(needle),
    );
  });
}
