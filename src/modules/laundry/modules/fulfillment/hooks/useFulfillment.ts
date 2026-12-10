import { useLiveQuery } from "dexie-react-hooks";
import { laundryDb } from "../../../db/database";
import type { Employee, OrderEmployee, OrderTag, Tag } from "../../../db/types";
import type { FulfillmentRow } from "../types";

export function useFulfillmentRows(): FulfillmentRow[] | undefined {
  return useLiveQuery(async () => {
    const [orders, lines, customers, assignments, employees, tags, orderTags] =
      await Promise.all([
        laundryDb.orders.toArray(),
        laundryDb.orderLines.toArray(),
        laundryDb.customers.toArray(),
        laundryDb.orderEmployees.toArray(),
        laundryDb.employees.toArray(),
        laundryDb.tags.toArray(),
        laundryDb.orderTags.toArray(),
      ]);

    const activeOrders = orders
      .filter((order) => order.deletedAt === null && order.status === "Confirmed")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const ordersById = new Map(activeOrders.map((order) => [order.id, order]));
    const customersById = new Map(customers.map((customer) => [customer.id, customer]));
    const employeesById = new Map(employees.map((employee) => [employee.id, employee]));

    const employeesByOrder = new Map<string, Employee[]>();
    for (const assignment of assignments as OrderEmployee[]) {
      const order = ordersById.get(assignment.orderId);
      if (!order) continue;
      const employee = employeesById.get(assignment.employeeId);
      if (!employee || employee.deletedAt !== null) continue;
      const list = employeesByOrder.get(assignment.orderId);
      if (list) {
        list.push(employee);
      } else {
        employeesByOrder.set(assignment.orderId, [employee]);
      }
    }
    for (const list of employeesByOrder.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name));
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
      rows.push({
        order,
        line,
        customerName: customersById.get(order.customerId)?.name ?? "Unknown customer",
        employees: employeesByOrder.get(order.id) ?? [],
        tags: tagsByOrder.get(order.id) ?? [],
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
      if (list) {
        list.push(employee);
      } else {
        grouped.set(assignment.orderId, [employee]);
      }
    }
    for (const list of grouped.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return grouped;
  }, []);
}
