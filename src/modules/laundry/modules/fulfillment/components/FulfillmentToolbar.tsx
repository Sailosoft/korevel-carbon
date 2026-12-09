"use client";

import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import type { Employee, OrderLineStatus } from "../../../db/types";
import { SectionCard } from "../../../shared/components/SectionCard";
import { LINE_STATUS_LABEL } from "../../orders/types";
import type { FulfillmentFilters } from "../types";
import { FULFILLMENT_STATUSES } from "../types";

type FulfillmentToolbarProps = {
  filters: FulfillmentFilters;
  employees: Employee[];
  onFiltersChange: (filters: FulfillmentFilters) => void;
};

export function FulfillmentToolbar({
  filters,
  employees,
  onFiltersChange,
}: FulfillmentToolbarProps) {
  return (
    <SectionCard sx={{ p: 2 }}>
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={1.5}
        sx={{ alignItems: { xs: "stretch", md: "center" } }}
      >
        <TextField
          size="small"
          label="Search tasks"
          placeholder="Order, customer, or line"
          value={filters.search}
          onChange={(event) => onFiltersChange({ ...filters, search: event.target.value })}
          sx={{ flex: 1, minWidth: 0 }}
        />
        <FormControl size="small" sx={{ minWidth: 220 }}>
          <InputLabel id="fulfillment-employee-filter">Employee</InputLabel>
          <Select
            labelId="fulfillment-employee-filter"
            label="Employee"
            value={filters.employeeId ?? ""}
            onChange={(event) => {
              const next = String(event.target.value);
              onFiltersChange({ ...filters, employeeId: next === "" ? null : next });
            }}
          >
            <MenuItem value="">
              <em>All employees</em>
            </MenuItem>
            {employees.map((employee) => (
              <MenuItem key={employee.id} value={employee.id}>
                {employee.name}
                {employee.role ? ` — ${employee.role}` : ""}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel id="fulfillment-status-filter">Status</InputLabel>
          <Select
            labelId="fulfillment-status-filter"
            label="Status"
            value={filters.status ?? ""}
            onChange={(event) => {
              const next = String(event.target.value);
              onFiltersChange({
                ...filters,
                status: next === "" ? null : (next as OrderLineStatus),
              });
            }}
          >
            <MenuItem value="">
              <em>All statuses</em>
            </MenuItem>
            {FULFILLMENT_STATUSES.map((status) => (
              <MenuItem key={status} value={status}>
                {LINE_STATUS_LABEL[status]}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Stack>
    </SectionCard>
  );
}
