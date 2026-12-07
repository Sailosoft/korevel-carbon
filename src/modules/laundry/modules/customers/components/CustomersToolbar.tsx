"use client";

import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import { SectionCard } from "../../../shared/components/SectionCard";

type CustomersToolbarProps = {
  search: string;
  onSearchChange: (value: string) => void;
  onAdd: () => void;
};

export function CustomersToolbar({ search, onSearchChange, onAdd }: CustomersToolbarProps) {
  return (
    <SectionCard sx={{ p: 2 }}>
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={1.5}
        sx={{ alignItems: { xs: "stretch", md: "center" } }}
      >
        <TextField
          size="small"
          label="Search customers"
          placeholder="Name or contact number"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          sx={{ minWidth: { xs: "100%", md: 280 }, flex: 1 }}
        />
        <Button variant="contained" onClick={onAdd} sx={{ ml: { md: "auto" } }}>
          Add customer
        </Button>
      </Stack>
    </SectionCard>
  );
}
