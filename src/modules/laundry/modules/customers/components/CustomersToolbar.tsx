"use client";

import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import { SectionCard } from "../../../shared/components/SectionCard";
import { ToolbarStack } from "../../../shared/components/ToolbarStack";

type CustomersToolbarProps = {
  search: string;
  onSearchChange: (value: string) => void;
  onAdd: () => void;
};

export function CustomersToolbar({ search, onSearchChange, onAdd }: CustomersToolbarProps) {
  return (
    <SectionCard sx={{ p: 2 }}>
      <ToolbarStack>
        <TextField
          size="small"
          label="Search customers"
          placeholder="Name or contact number"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          sx={{ flex: 1, minWidth: { xs: 0, md: 260 } }}
        />
        <Button variant="contained" onClick={onAdd} sx={{ ml: { sm: "auto" } }}>
          Add customer
        </Button>
      </ToolbarStack>
    </SectionCard>
  );
}
