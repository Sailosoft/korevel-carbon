"use client";

import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import AddIcon from "@mui/icons-material/Add";
import { SectionCard } from "../../../shared/components/SectionCard";

type EmployeesToolbarProps = {
  search: string;
  onSearchChange: (value: string) => void;
  onAdd: () => void;
};

export function EmployeesToolbar({ search, onSearchChange, onAdd }: EmployeesToolbarProps) {
  return (
    <SectionCard sx={{ p: 2 }}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1.5}
        sx={{ alignItems: { xs: "stretch", sm: "center" } }}
      >
        <TextField
          size="small"
          label="Search employees"
          placeholder="Name, role, or phone"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          sx={{ flex: 1, minWidth: 0 }}
        />
        <Button variant="contained" startIcon={<AddIcon />} onClick={onAdd}>
          Add employee
        </Button>
      </Stack>
    </SectionCard>
  );
}
