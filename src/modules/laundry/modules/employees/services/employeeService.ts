import { laundryDb } from "../../../db/database";
import type { Employee } from "../../../db/types";
import { assertPermission } from "../../auth/services/actor";
import { ID_PREFIX, newId } from "../../../lib/ids";
import { requiredText } from "../../../lib/validation";
import { recordOrderEvent } from "../../orders/services/orderEventService";
import type { EmployeeInput } from "../types";

function optionalText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export async function saveEmployee(input: EmployeeInput): Promise<Employee> {
  await assertPermission("employees.manage");
  const name = requiredText(input.name, "Employee name");
  const role = optionalText(input.role);
  const phone = optionalText(input.phone);
  const now = new Date().toISOString();

  return laundryDb.transaction("rw", laundryDb.employees, async () => {
    if (input.id) {
      const existing = await laundryDb.employees.get(input.id);
      if (!existing || existing.deletedAt !== null) {
        throw new Error("This employee no longer exists.");
      }
      const updated: Employee = {
        ...existing,
        name,
        role,
        phone,
        isActive: input.isActive,
        updatedAt: now,
      };
      await laundryDb.employees.put(updated);
      return updated;
    }

    const created: Employee = {
      id: newId(ID_PREFIX.employee),
      name,
      role,
      phone,
      isActive: input.isActive,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await laundryDb.employees.add(created);
    return created;
  });
}

export async function archiveEmployee(id: string): Promise<void> {
  await assertPermission("employees.manage");
  const affectedOrderIds = await laundryDb.transaction(
    "rw",
    laundryDb.employees,
    laundryDb.orderEmployees,
    laundryDb.orderLineEmployees,
    laundryDb.orderLines,
    async () => {
      const employee = await laundryDb.employees.get(id);
      if (!employee || employee.deletedAt !== null) {
        throw new Error("This employee no longer exists.");
      }
      const assignments = await laundryDb.orderEmployees
        .where("employeeId")
        .equals(id)
        .toArray();
      const lineAssignments = await laundryDb.orderLineEmployees
        .where("employeeId")
        .equals(id)
        .toArray();
      const now = new Date().toISOString();
      await laundryDb.employees.put({
        ...employee,
        isActive: false,
        deletedAt: now,
        updatedAt: now,
      });
      await laundryDb.orderEmployees.where("employeeId").equals(id).delete();
      await laundryDb.orderLineEmployees.where("employeeId").equals(id).delete();
      const orderIds = new Set(assignments.map((assignment) => assignment.orderId));
      for (const lineAssignment of lineAssignments) {
        const line = await laundryDb.orderLines.get(lineAssignment.orderLineId);
        if (line) orderIds.add(line.orderId);
      }
      return { orderIds: Array.from(orderIds) };
    },
  );

  for (const orderId of affectedOrderIds.orderIds) {
    await recordOrderEvent(orderId, "EmployeesAssigned", "An assigned employee was archived.");
  }
}

export async function assignEmployeesToOrder(
  orderId: string,
  employeeIds: string[],
): Promise<Employee[]> {
  const uniqueIds = Array.from(new Set(employeeIds.filter((id) => id !== "")));

  const assigned = await laundryDb.transaction(
    "rw",
    laundryDb.orders,
    laundryDb.employees,
    laundryDb.orderEmployees,
    async () => {
      const order = await laundryDb.orders.get(orderId);
      if (!order || order.deletedAt !== null) {
        throw new Error("This order no longer exists.");
      }

      const employees: Employee[] = [];
      for (const employeeId of uniqueIds) {
        const employee = await laundryDb.employees.get(employeeId);
        if (!employee || employee.deletedAt !== null) {
          throw new Error("One of the selected employees no longer exists.");
        }
        employees.push(employee);
      }

      const now = new Date().toISOString();
      await laundryDb.orderEmployees.where("orderId").equals(orderId).delete();
      if (uniqueIds.length > 0) {
        await laundryDb.orderEmployees.bulkPut(
          uniqueIds.map((employeeId) => ({
            id: newId(ID_PREFIX.orderEmployee),
            orderId,
            employeeId,
            createdAt: now,
          })),
        );
      }
      return employees;
    },
  );

  const names = assigned.map((employee) => employee.name).join(", ");
  await recordOrderEvent(
    orderId,
    "EmployeesAssigned",
    assigned.length === 0 ? "Team cleared." : `Assigned team: ${names}.`,
  );

  return assigned;
}
