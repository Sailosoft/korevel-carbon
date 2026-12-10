"use client";

import Badge from "@mui/material/Badge";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import FilterListIcon from "@mui/icons-material/FilterList";
import { SectionCard } from "../../../shared/components/SectionCard";
import { ToolbarStack } from "../../../shared/components/ToolbarStack";
import type { FulfillmentFilters } from "../types";

type FulfillmentToolbarProps = {
  filters: FulfillmentFilters;
  activeFilterCount: number;
  onSearchChange: (value: string) => void;
  onOpenFilters: () => void;
};

export function FulfillmentToolbar({
  filters,
  activeFilterCount,
  onSearchChange,
  onOpenFilters,
}: FulfillmentToolbarProps) {
  return (
    <SectionCard sx={{ p: 2 }}>
      <ToolbarStack>
        <TextField
          size="small"
          label="Search tasks"
          placeholder="Order, customer, or line"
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
      </ToolbarStack>
    </SectionCard>
  );
}
