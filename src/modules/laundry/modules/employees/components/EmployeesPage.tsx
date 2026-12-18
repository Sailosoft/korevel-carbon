"use client";

import { useMemo, useState } from "react";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { Employee } from "../../../db/types";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { PageHeader } from "../../../shared/components/PageHeader";
import { useUiStore } from "../../../stores/uiStore";
import { DeleteEmployeeDialog } from "./DeleteEmployeeDialog";
import { EmployeeDialog } from "./EmployeeDialog";
import { EmployeesTable } from "./EmployeesTable";
import { EmployeesToolbar } from "./EmployeesToolbar";
import { useAllOrderEmployees, useEmployees, useLinkedUsers } from "../hooks/useEmployees";
import { saveEmployee } from "../services/employeeService";

export function EmployeesPage() {
  const employees = useEmployees();
  const assignments = useAllOrderEmployees();
  const linkedUsers = useLinkedUsers();
  const notify = useUiStore((state) => state.notify);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 200);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [deleting, setDeleting] = useState<Employee | null>(null);

  const orderCountByEmployee = useMemo(() => {
    const counts = new Map<string, number>();
    for (const assignment of assignments ?? []) {
      counts.set(assignment.employeeId, (counts.get(assignment.employeeId) ?? 0) + 1);
    }
    return counts;
  }, [assignments]);

  const rows = useMemo(() => {
    const needle = debouncedSearch.trim().toLowerCase();
    const list = employees ?? [];
    if (needle === "") return list;
    return list.filter((employee) =>
      [employee.name, employee.role ?? "", employee.phone ?? ""].some((value) =>
        value.toLowerCase().includes(needle),
      ),
    );
  }, [employees, debouncedSearch]);

  const handleAdd = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const handleEdit = (employee: Employee) => {
    setEditing(employee);
    setDialogOpen(true);
  };

  const handleToggleActive = async (employee: Employee) => {
    try {
      await saveEmployee({
        id: employee.id,
        name: employee.name,
        role: employee.role ?? "",
        phone: employee.phone ?? "",
        isActive: !employee.isActive,
      });
      notify(
        `${employee.name} ${employee.isActive ? "deactivated" : "activated"}.`,
        "success",
      );
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : String(cause), "error");
    }
  };

  return (
    <Stack spacing={{ xs: 2, sm: 3 }}>
      <PageHeader
        title="Employees"
        subtitle="Manage the people who work on laundry orders, then assign them from fulfillment or the order page."
      />
      <EmployeesToolbar search={search} onSearchChange={setSearch} onAdd={handleAdd} />
      <EmployeesTable
        rows={rows}
        orderCountByEmployee={orderCountByEmployee}
        linkedUsers={linkedUsers}
        loading={employees === undefined || assignments === undefined || linkedUsers === undefined}
        onEdit={handleEdit}
        onArchive={setDeleting}
        onToggleActive={handleToggleActive}
      />
      <Typography variant="body2" color="text.secondary">
        {rows.length} of {employees?.length ?? 0} employees shown
      </Typography>
      <EmployeeDialog
        open={dialogOpen}
        employee={editing}
        linkedUser={editing ? linkedUsers?.get(editing.id) ?? null : null}
        onClose={() => setDialogOpen(false)}
      />
      <DeleteEmployeeDialog
        open={deleting !== null}
        employee={deleting}
        linkedUser={deleting ? linkedUsers?.get(deleting.id) ?? null : null}
        onClose={() => setDeleting(null)}
      />
    </Stack>
  );
}
