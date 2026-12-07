"use client";

import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import type { OrderStatus } from "../../../db/types";
import { SectionCard } from "../../../shared/components/SectionCard";
import { ORDER_STATUS_OPTIONS } from "../types";

type OrdersToolbarProps = {
  search: string;
  status: OrderStatus | null;
  onSearchChange: (value: string) => void;
  onStatusChange: (status: OrderStatus | null) => void;
  onNewOrder: () => void;
};

export function OrdersToolbar({
  search,
  status,
  onSearchChange,
  onStatusChange,
  onNewOrder,
}: OrdersToolbarProps) {
  return (
    <SectionCard sx={{ p: 2 }}>
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={1.5}
        sx={{ alignItems: { xs: "stretch", md: "center" } }}
      >
        <TextField
          size="small"
          label="Search orders"
          placeholder="Order number or customer"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          sx={{ minWidth: { xs: "100%", md: 280 }, flex: 1 }}
        />
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel id="order-status-filter-label">Status</InputLabel>
          <Select
            labelId="order-status-filter-label"
            label="Status"
            value={status ?? ""}
            onChange={(event) => {
              const next = String(event.target.value);
              onStatusChange(next === "" ? null : (next as OrderStatus));
            }}
          >
            <MenuItem value="">
              <em>All statuses</em>
            </MenuItem>
            {ORDER_STATUS_OPTIONS.map((option) => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <Button variant="contained" onClick={onNewOrder} sx={{ ml: { md: "auto" } }}>
          New order
        </Button>
      </Stack>
    </SectionCard>
  );
}
