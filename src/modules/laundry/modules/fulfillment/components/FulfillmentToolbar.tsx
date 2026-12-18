"use client";

import Badge from "@mui/material/Badge";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import FilterListIcon from "@mui/icons-material/FilterList";
import TableRowsOutlined from "@mui/icons-material/TableRowsOutlined";
import ViewKanbanOutlined from "@mui/icons-material/ViewKanbanOutlined";
import { SectionCard } from "../../../shared/components/SectionCard";
import { ToolbarStack } from "../../../shared/components/ToolbarStack";
import type { FulfillmentFilters } from "../types";

type FulfillmentToolbarProps = {
  filters: FulfillmentFilters;
  activeFilterCount: number;
  viewMode: "table" | "board";
  onSearchChange: (value: string) => void;
  onOpenFilters: () => void;
  onViewModeChange: (mode: "table" | "board") => void;
};

export function FulfillmentToolbar({
  filters,
  activeFilterCount,
  viewMode,
  onSearchChange,
  onOpenFilters,
  onViewModeChange,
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
        <ToggleButtonGroup
          size="small"
          exclusive
          value={viewMode}
          onChange={(_event, value) => {
            if (value === "table" || value === "board") onViewModeChange(value);
          }}
        >
          <ToggleButton value="table" aria-label="Table view">
            <TableRowsOutlined fontSize="small" />
          </ToggleButton>
          <ToggleButton value="board" aria-label="Kanban board view">
            <ViewKanbanOutlined fontSize="small" />
          </ToggleButton>
        </ToggleButtonGroup>
        <Stack sx={{ display: "none" }} />
      </ToolbarStack>
    </SectionCard>
  );
}
