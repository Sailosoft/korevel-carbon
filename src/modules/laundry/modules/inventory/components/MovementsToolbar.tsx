"use client";

import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import TextField from "@mui/material/TextField";
import type { StockMovementType } from "../../../db/types";
import { SectionCard } from "../../../shared/components/SectionCard";
import { ToolbarStack } from "../../../shared/components/ToolbarStack";
import type { SelectOption } from "../../catalog/types";
import { STOCK_MOVEMENT_LABEL, STOCK_MOVEMENT_TYPES, type MovementFilters } from "../types";

type MovementsToolbarProps = {
  filters: MovementFilters;
  itemOptions: SelectOption[];
  onFiltersChange: (filters: MovementFilters) => void;
};

export function MovementsToolbar({ filters, itemOptions, onFiltersChange }: MovementsToolbarProps) {
  return (
    <SectionCard sx={{ p: 2 }}>
      <ToolbarStack>
        <TextField
          size="small"
          label="Search movements"
          placeholder="Note or item name"
          value={filters.search}
          onChange={(event) => onFiltersChange({ ...filters, search: event.target.value })}
          sx={{ flex: 1, minWidth: { xs: 0, md: 220 } }}
        />
        <FormControl size="small" sx={{ minWidth: { xs: 0, sm: 180 } }}>
          <InputLabel id="movement-item-filter-label">Item</InputLabel>
          <Select
            labelId="movement-item-filter-label"
            label="Item"
            value={filters.itemId ?? ""}
            onChange={(event) => {
              const next = String(event.target.value);
              onFiltersChange({ ...filters, itemId: next === "" ? null : next });
            }}
          >
            <MenuItem value="">
              <em>All items</em>
            </MenuItem>
            {itemOptions.map((option) => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: { xs: 0, sm: 170 } }}>
          <InputLabel id="movement-type-filter-label">Type</InputLabel>
          <Select
            labelId="movement-type-filter-label"
            label="Type"
            value={filters.type ?? ""}
            onChange={(event) => {
              const next = String(event.target.value);
              onFiltersChange({
                ...filters,
                type: next === "" ? null : (next as StockMovementType),
              });
            }}
          >
            <MenuItem value="">
              <em>All types</em>
            </MenuItem>
            {STOCK_MOVEMENT_TYPES.map((type) => (
              <MenuItem key={type} value={type}>
                {STOCK_MOVEMENT_LABEL[type]}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </ToolbarStack>
    </SectionCard>
  );
}
