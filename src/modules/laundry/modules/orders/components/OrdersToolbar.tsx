"use client";

import Badge from "@mui/material/Badge";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import FilterListIcon from "@mui/icons-material/FilterList";
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined";
import { SectionCard } from "../../../shared/components/SectionCard";
import { ToolbarStack } from "../../../shared/components/ToolbarStack";
import type { OrderFilters } from "../types";

type OrdersToolbarProps = {
  filters: OrderFilters;
  activeFilterCount: number;
  onSearchChange: (value: string) => void;
  onOpenFilters: () => void;
  onManageTags: () => void;
  onNewOrder: () => void;
};

export function OrdersToolbar({
  filters,
  activeFilterCount,
  onSearchChange,
  onOpenFilters,
  onManageTags,
  onNewOrder,
}: OrdersToolbarProps) {
  return (
    <SectionCard sx={{ p: 2 }}>
      <ToolbarStack>
        <TextField
          size="small"
          label="Search orders"
          placeholder="Order number or customer"
          value={filters.search}
          onChange={(event) => onSearchChange(event.target.value)}
          sx={{ flex: 1, minWidth: { xs: 0, md: 240 } }}
        />
        <Button
          variant="outlined"
          onClick={onOpenFilters}
          startIcon={
            <Badge
              color="primary"
              badgeContent={activeFilterCount}
              invisible={activeFilterCount === 0}
            >
              <FilterListIcon />
            </Badge>
          }
        >
          Filters
        </Button>
        <Button variant="text" onClick={onManageTags} startIcon={<LocalOfferOutlinedIcon />}>
          Manage tags
        </Button>
        <Button variant="contained" onClick={onNewOrder} sx={{ ml: { sm: "auto" } }}>
          New order
        </Button>
      </ToolbarStack>
    </SectionCard>
  );
}
