"use client";

import { useState } from "react";
import Autocomplete from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import type { Employee } from "../../../db/types";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { useActiveEmployees } from "../../employees/hooks/useEmployees";
import { assignEmployeesToLine } from "../services/lineAssignmentService";

type AssignLineEmployeesDialogProps = {
  open: boolean;
  lineId: string | null;
  lineLabel?: string;
  currentEmployeeIds: string[];
  onClose: () => void;
};

export function AssignLineEmployeesDialog({
  open,
  lineId,
  lineLabel,
  currentEmployeeIds,
  onClose,
}: AssignLineEmployeesDialogProps) {
  const notify = useUiStore((state) => state.notify);
  const employees = useActiveEmployees();
  const [selectedIds, setSelectedIds] = useState<string[]>(currentEmployeeIds);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [previous, setPrevious] = useState({ open, lineId });
  if (previous.open !== open || previous.lineId !== lineId) {
    setPrevious({ open, lineId });
    if (open) {
      setSelectedIds(currentEmployeeIds);
      setError(null);
    }
  }

  const options = employees ?? [];
  const selected = options.filter((employee) => selectedIds.includes(employee.id));

  const handleSave = async () => {
    if (!lineId || saving) return;
    setSaving(true);
    setError(null);
    try {
      const assigned = await assignEmployeesToLine(lineId, selectedIds);
      notify(
        assigned.length === 0
          ? "Line assignments cleared."
          : `${assigned.length} employee(s) assigned to this line.`,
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
      title="Assign employees to line"
      description={lineLabel ? `${lineLabel} — this assignment is tracked per service line.` : "Choose employees working on this specific line."}
      error={error}
      busy={saving}
      actions={
        <>
          <Button onClick={onClose} color="inherit" disabled={saving}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? "Saving…" : "Save assignment"}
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
        getOptionLabel={(option) => (option.role ? `${option.name} — ${option.role}` : option.name)}
        isOptionEqualToValue={(option, value) => option.id === value.id}
        renderInput={(params) => (
          <TextField {...params} label="Employees" size="small" placeholder="Add employees" />
        )}
      />
    </FormDialog>
  );
}
