import { isWithinDateRange, resolveDateRange } from "../../../lib/dateRange";
import type { OrderFilters, OrderListRow } from "../types";

export function filterOrderListRows(
  rows: OrderListRow[],
  filters: OrderFilters,
): OrderListRow[] {
  const needle = filters.search.trim().toLowerCase();
  const range = resolveDateRange(filters.date);

  return rows.filter((row) => {
    if (filters.statuses.length > 0 && !filters.statuses.includes(row.order.status)) {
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
    if (filters.paymentState === "outstanding" && row.outstanding <= 0) return false;
    if (filters.paymentState === "paid" && row.outstanding > 0) return false;

    if (needle === "") return true;
    return [row.order.orderNumber, row.customerName].some((value) =>
      value.toLowerCase().includes(needle),
    );
  });
}
