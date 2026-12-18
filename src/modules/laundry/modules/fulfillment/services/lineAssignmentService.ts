import { laundryDb } from "../../../db/database";
import type { Employee } from "../../../db/types";
import { ID_PREFIX, newId } from "../../../lib/ids";
import { recordOrderEvent } from "../../orders/services/orderEventService";

export async function assignEmployeesToLine(
  lineId: string,
  employeeIds: string[],
): Promise<Employee[]> {
  const unique = Array.from(new Set(employeeIds.filter((id) => id !== "")));
  const line = await laundryDb.orderLines.get(lineId);
  if (!line || line.deletedAt !== null) throw new Error("This line no longer exists.");
  const employees: Employee[] = [];
  for (const id of unique) {
    const employee = await laundryDb.employees.get(id);
    if (!employee || employee.deletedAt !== null) throw new Error("An employee no longer exists.");
    employees.push(employee);
  }
  const now = new Date().toISOString();
  await laundryDb.transaction("rw", laundryDb.orderLineEmployees, async () => {
    await laundryDb.orderLineEmployees.where("orderLineId").equals(lineId).delete();
    if (unique.length > 0) {
      await laundryDb.orderLineEmployees.bulkPut(
        unique.map((employeeId) => ({
          id: newId(ID_PREFIX.lineEmployee),
          orderLineId: lineId,
          employeeId,
          createdAt: now,
        })),
      );
    }
  });
  await recordOrderEvent(
    line.orderId,
    "LineEmployeesAssigned",
    employees.length === 0
      ? `Line team cleared for ${line.description}.`
      : `${line.description} assigned to ${employees.map((employee) => employee.name).join(", ")}.`,
    { orderLineId: lineId },
  );
  return employees;
}

export async function assignEmployeesToLines(
  lineIds: string[],
  employeeIds: string[],
  mode: "replace" | "add" | "remove" = "replace",
): Promise<void> {
  for (const lineId of lineIds) {
    if (mode === "replace") {
      await assignEmployeesToLine(lineId, employeeIds);
      continue;
    }
    const current = await laundryDb.orderLineEmployees.where("orderLineId").equals(lineId).toArray();
    const currentIds = new Set(current.map((row) => row.employeeId));
    const nextIds =
      mode === "add"
        ? Array.from(new Set([...currentIds, ...employeeIds]))
        : Array.from(currentIds).filter((id) => !employeeIds.includes(id));
    await assignEmployeesToLine(lineId, nextIds);
  }
}

export async function copyOrderTeamToLines(orderId: string): Promise<number> {
  const team = await laundryDb.orderEmployees.where("orderId").equals(orderId).toArray();
  const employeeIds = team.map((row) => row.employeeId);
  const lines = (
    await laundryDb.orderLines.where("orderId").equals(orderId).toArray()
  ).filter((line) => line.deletedAt === null && line.lineType === "Service");
  for (const line of lines) {
    await assignEmployeesToLine(line.id, employeeIds);
  }
  return lines.length;
}
