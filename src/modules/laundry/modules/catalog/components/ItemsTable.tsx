"use client";

import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";
import {
  DataGrid,
  GridActionsCellItem,
  type GridColDef,
} from "@mui/x-data-grid";
import type { Item } from "../../../db/types";
import { formatCount, formatQuantity } from "../../../lib/format";
import { formatMoney } from "../../../lib/money";
import { EmptyState } from "../../../shared/components/EmptyState";
import { SectionCard } from "../../../shared/components/SectionCard";
import { StatusChip } from "../../../shared/components/StatusChip";
import { ITEM_UNIT_LABEL } from "../types";
import { isLowStock } from "../services/catalogStats";

type ItemsTableProps = {
  rows: Item[];
  usageCounts: Map<string, number>;
  loading: boolean;
  onEdit: (item: Item) => void;
  onArchive: (item: Item) => void;
  onToggleActive: (item: Item) => void;
};

function ItemsEmptyOverlay() {
  return (
    <EmptyState
      title="No items found"
      description="Add a stock item such as detergent, softener, bags, or hangers."
    />
  );
}

export function ItemsTable({
  rows,
  usageCounts,
  loading,
  onEdit,
  onArchive,
  onToggleActive,
}: ItemsTableProps) {
  const columns: GridColDef<Item>[] = [
    {
      field: "sku",
      headerName: "SKU",
      width: 130,
      valueFormatter: (value) => (value ? String(value) : "—"),
    },
    {
      field: "name",
      headerName: "Item",
      flex: 1,
      minWidth: 200,
      renderCell: (params) => (
        <Stack spacing={0} sx={{ justifyContent: "center", height: "100%" }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {params.row.name}
          </Typography>
          {usageCounts.get(params.row.id) ? (
            <Typography variant="caption" color="text.secondary">
              Used in {usageCounts.get(params.row.id)} recipe(s)
            </Typography>
          ) : null}
        </Stack>
      ),
    },
    {
      field: "unit",
      headerName: "Unit",
      width: 80,
      valueFormatter: (value) => ITEM_UNIT_LABEL[value as Item["unit"]] ?? "—",
    },
    {
      field: "value",
      headerName: "Price",
      width: 130,
      align: "right",
      headerAlign: "right",
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    {
      field: "stockQuantity",
      headerName: "On hand",
      width: 140,
      renderCell: (params) => (
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", height: "100%" }}>
          <Typography variant="body2">
            {formatQuantity(params.row.stockQuantity, ITEM_UNIT_LABEL[params.row.unit])}
          </Typography>
          {isLowStock(params.row) ? <StatusChip label="Low" tone="warning" variant="outlined" /> : null}
        </Stack>
      ),
    },
    {
      field: "reorderLevel",
      headerName: "Reorder at",
      width: 120,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.reorderLevel,
      valueFormatter: (value) => (value === null || value === undefined ? "—" : formatCount(Number(value))),
    },
    {
      field: "isActive",
      headerName: "Active",
      width: 100,
      renderCell: (params) => (
        <Switch
          size="small"
          checked={params.row.isActive}
          onChange={() => onToggleActive(params.row)}
        />
      ),
    },
    {
      field: "actions",
      headerName: "",
      type: "actions",
      width: 140,
      getActions: (params) => [
        <GridActionsCellItem
          key="edit"
          label="Edit"
          icon={
            <Typography variant="caption" sx={{ fontWeight: 700, color: "primary.main" }}>
              Edit
            </Typography>
          }
          onClick={() => onEdit(params.row)}
        />,
        <GridActionsCellItem
          key="archive"
          label="Archive"
          icon={
            <Typography variant="caption" sx={{ fontWeight: 700, color: "error.main" }}>
              Archive
            </Typography>
          }
          onClick={() => onArchive(params.row)}
        />,
      ],
    },
  ];

  return (
    <SectionCard sx={{ p: 0, overflow: "hidden" }}>
      <Box sx={{ height: 560, width: "100%" }}>
        <DataGrid
          rows={rows}
          columns={columns}
          loading={loading}
          pageSizeOptions={[10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
          disableRowSelectionOnClick
          slots={{ noRowsOverlay: ItemsEmptyOverlay }}
          sx={{
            border: 0,
            bgcolor: "transparent",
            "& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within": { outline: "none" },
          }}
        />
      </Box>
    </SectionCard>
  );
}
