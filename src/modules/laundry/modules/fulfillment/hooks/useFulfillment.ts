import { useLiveQuery } from "dexie-react-hooks";
import { laundryDb } from "../../../db/database";
import type { Employee, OrderTag, Tag } from "../../../db/types";
import type { FulfillmentRow } from "../types";

export function useFulfillmentRows(): FulfillmentRow[] | undefined {
  return useLiveQuery(async () => {
    const [orders, lines, customers, lineAssignments, employees, tags, orderTags, garments] =
      await Promise.all([
        laundryDb.orders.toArray(),
        laundryDb.orderLines.toArray(),
        laundryDb.customers.toArray(),
        laundryDb.orderLineEmployees.toArray(),
        laundryDb.employees.toArray(),
        laundryDb.tags.toArray(),
        laundryDb.orderTags.toArray(),
        laundryDb.garments.toArray(),
      ]);

    const activeOrders = orders
      .filter((order) => order.deletedAt === null && order.status === "Confirmed")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const ordersById = new Map(activeOrders.map((order) => [order.id, order]));
    const customersById = new Map(customers.map((customer) => [customer.id, customer]));
    const employeesById = new Map(employees.map((employee) => [employee.id, employee]));

    const employeesByLine = new Map<string, Employee[]>();
    for (const assignment of lineAssignments) {
      const employee = employeesById.get(assignment.employeeId);
      if (!employee || employee.deletedAt !== null) continue;
      const list = employeesByLine.get(assignment.orderLineId);
      if (list) list.push(employee);
      else employeesByLine.set(assignment.orderLineId, [employee]);
    }
    for (const list of employeesByLine.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }

    const garmentTotals = new Map<string, { total: number; ready: number }>();
    for (const garment of garments) {
      if (garment.deletedAt !== null) continue;
      const entry = garmentTotals.get(garment.orderLineId) ?? { total: 0, ready: 0 };
      entry.total += 1;
      if (garment.status === "Ready" || garment.status === "Claimed") entry.ready += 1;
      garmentTotals.set(garment.orderLineId, entry);
    }

    const tagsById = new Map(tags.map((tag) => [tag.id, tag]));
    const tagsByOrder = new Map<string, Tag[]>();
    for (const link of orderTags as OrderTag[]) {
      const tag = tagsById.get(link.tagId);
      if (!tag) continue;
      const list = tagsByOrder.get(link.orderId);
      if (list) list.push(tag);
      else tagsByOrder.set(link.orderId, [tag]);
    }
    for (const list of tagsByOrder.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }

    const rows: FulfillmentRow[] = [];
    for (const line of lines) {
      if (line.deletedAt !== null) continue;
      if (line.lineType !== "Service") continue;
      if (line.status === "Claimed" || line.status === "Cancelled") continue;
      const order = ordersById.get(line.orderId);
      if (!order) continue;
      const garmentInfo = garmentTotals.get(line.id) ?? { total: 0, ready: 0 };
      rows.push({
        order,
        line,
        customerName: customersById.get(order.customerId)?.name ?? "Unknown customer",
        employees: employeesByLine.get(line.id) ?? [],
        tags: tagsByOrder.get(order.id) ?? [],
        garmentTotal: garmentInfo.total,
        garmentReady: garmentInfo.ready,
      });
    }

    return rows.sort((a, b) => {
      if (a.order.createdAt !== b.order.createdAt) {
        return b.order.createdAt.localeCompare(a.order.createdAt);
      }
      return a.line.createdAt.localeCompare(b.line.createdAt);
    });
  }, []);
}

export function useEmployeesByOrder(): Map<string, Employee[]> | undefined {
  return useLiveQuery(async () => {
    const [assignments, employees] = await Promise.all([
      laundryDb.orderEmployees.toArray(),
      laundryDb.employees.toArray(),
    ]);
    const employeesById = new Map(employees.map((employee) => [employee.id, employee]));
    const grouped = new Map<string, Employee[]>();
    for (const assignment of assignments) {
      const employee = employeesById.get(assignment.employeeId);
      if (!employee || employee.deletedAt !== null) continue;
      const list = grouped.get(assignment.orderId);
      if (list) list.push(employee);
      else grouped.set(assignment.orderId, [employee]);
    }
    for (const list of grouped.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return grouped;
  }, []);
}

export function useLineEmployees(orderId: string | null): Map<string, Employee[]> | undefined {
  return useLiveQuery(async () => {
    if (!orderId) return new Map();
    const [lines, assignments, employees] = await Promise.all([
      laundryDb.orderLines.where("orderId").equals(orderId).toArray(),
      laundryDb.orderLineEmployees.toArray(),
      laundryDb.employees.toArray(),
    ]);
    const lineIds = new Set(lines.map((line) => line.id));
    const employeesById = new Map(employees.map((employee) => [employee.id, employee]));
    const grouped = new Map<string, Employee[]>();
    for (const assignment of assignments) {
      if (!lineIds.has(assignment.orderLineId)) continue;
      const employee = employeesById.get(assignment.employeeId);
      if (!employee || employee.deletedAt !== null) continue;
      const list = grouped.get(assignment.orderLineId);
      if (list) list.push(employee);
      else grouped.set(assignment.orderLineId, [employee]);
    }
    return grouped;
  }, [orderId]);
}
