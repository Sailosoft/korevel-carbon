import { useLiveQuery } from "dexie-react-hooks";
import { laundryDb } from "../../../db/database";
import type { Employee, OrderEmployee } from "../../../db/types";
import type { EmployeeOption } from "../types";

function sortEmployees(employees: Employee[]): Employee[] {
  return [...employees].sort((a, b) => a.name.localeCompare(b.name));
}

export function useEmployees(): Employee[] | undefined {
  return useLiveQuery(async () => {
    const employees = await laundryDb.employees.toArray();
    return sortEmployees(
      employees.filter((employee) => employee.deletedAt === null),
    );
  }, []);
}

export function useActiveEmployees(): Employee[] | undefined {
  return useLiveQuery(async () => {
    const employees = await laundryDb.employees.toArray();
    return sortEmployees(
      employees.filter(
        (employee) => employee.deletedAt === null && employee.isActive,
      ),
    );
  }, []);
}

export function useEmployeeOptions(): EmployeeOption[] | undefined {
  return useLiveQuery(async () => {
    const employees = await laundryDb.employees.toArray();
    return sortEmployees(
      employees.filter(
        (employee) => employee.deletedAt === null && employee.isActive,
      ),
    ).map((employee) => ({
      value: employee.id,
      label: employee.role ? `${employee.name} — ${employee.role}` : employee.name,
    }));
  }, []);
}

export function useAllOrderEmployees(): OrderEmployee[] | undefined {
  return useLiveQuery(async () => laundryDb.orderEmployees.toArray(), []);
}

export function useOrderEmployees(orderId: string | null): OrderEmployee[] | undefined {
  return useLiveQuery(async () => {
    if (!orderId) return [];
    return laundryDb.orderEmployees.where("orderId").equals(orderId).toArray();
  }, [orderId]);
}
