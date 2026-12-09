import type { Employee } from "../../db/types";

export type EmployeeInput = {
  id?: string;
  name: string;
  role: string;
  phone: string;
  isActive: boolean;
};

export type EmployeeFilters = {
  search: string;
  activeOnly: boolean;
};

export type EmployeeOption = {
  value: string;
  label: string;
};

export type EmployeeWithAssignment = Employee & {
  orderCount: number;
};
