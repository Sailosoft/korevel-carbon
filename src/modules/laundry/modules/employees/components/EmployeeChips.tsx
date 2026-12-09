"use client";

import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { Employee } from "../../../db/types";

type EmployeeChipsProps = {
  employees: Employee[];
  emptyLabel?: string;
  max?: number;
};

export function EmployeeChips({ employees, emptyLabel = "Unassigned", max }: EmployeeChipsProps) {
  if (employees.length === 0) {
    return (
      <Typography variant="caption" color="text.secondary">
        {emptyLabel}
      </Typography>
    );
  }

  const visible = max ? employees.slice(0, max) : employees;
  const hidden = max ? employees.length - visible.length : 0;

  return (
    <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap", gap: 0.5 }}>
      {visible.map((employee) => (
        <Chip key={employee.id} size="small" label={employee.name} />
      ))}
      {hidden > 0 ? <Chip size="small" variant="outlined" label={`+${hidden}`} /> : null}
    </Stack>
  );
}
