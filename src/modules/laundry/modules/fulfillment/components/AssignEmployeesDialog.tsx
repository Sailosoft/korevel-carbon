"use client";

import { useState } from "react";
import Autocomplete from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import type { Employee } from "../../../db/types";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { useActiveEmployees } from "../../employees/hooks/useEmployees";
import { assignEmployeesToOrder } from "../../employees/services/employeeService";

type AssignEmployeesDialogProps = {
  open: boolean;
  orderId: string | null;
  currentEmployeeIds: string[];
  onClose: () => void;
};

export function AssignEmployeesDialog({
  open,
  orderId,
  currentEmployeeIds,
  onClose,
}: AssignEmployeesDialogProps) {
  const notify = useUiStore((state) => state.notify);
  const employees = useActiveEmployees();
  const [selectedIds, setSelectedIds] = useState<string[]>(currentEmployeeIds);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [previous, setPrevious] = useState({ open, orderId });
  if (previous.open !== open || previous.orderId !== orderId) {
    setPrevious({ open, orderId });
    if (open) {
      setSelectedIds(currentEmployeeIds);
      setError(null);
    }
  }

  const options = employees ?? [];
  const selected = options.filter((employee) => selectedIds.includes(employee.id));

  const handleSave = async () => {
    if (!orderId || saving) return;
    setSaving(true);
    setError(null);
    try {
      const assigned = await assignEmployeesToOrder(orderId, selectedIds);
      notify(
        assigned.length === 0
          ? "Team cleared for this order."
          : `Assigned ${assigned.length} employee(s) to the order.`,
        "success",
      );
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title="Assign team"
      description="Choose the employees working on this order. Fulfillment can filter tasks by employee."
      error={error}
      busy={saving}
      actions={
        <>
          <Button onClick={onClose} color="inherit" disabled={saving}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? "Saving…" : "Save team"}
          </Button>
        </>
      }
    >
      <Autocomplete
        fullWidth
        multiple
        options={options}
        value={selected}
        onChange={(_event, value) => setSelectedIds(value.map((employee: Employee) => employee.id))}
        getOptionLabel={(option) =>
          option.role ? `${option.name} — ${option.role}` : option.name
        }
        isOptionEqualToValue={(option, value) => option.id === value.id}
        renderInput={(params) => (
          <TextField {...params} label="Employees" size="small" placeholder="Add employees" />
        )}
      />
    </FormDialog>
  );
}
