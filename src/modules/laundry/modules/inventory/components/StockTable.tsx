"use client";

import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import {
  DataGrid,
  GridActionsCellItem,
  type GridColDef,
} from "@mui/x-data-grid";
import { formatCount, formatQuantity } from "../../../lib/format";
import { EmptyState } from "../../../shared/components/EmptyState";
import { SectionCard } from "../../../shared/components/SectionCard";
import { StatusChip } from "../../../shared/components/StatusChip";
import { ITEM_UNIT_LABEL } from "../../catalog/types";
import type { StockRow } from "../types";

type StockTableProps = {
  rows: StockRow[];
  loading: boolean;
  onRestock: (row: StockRow) => void;
  onAdjust: (row: StockRow) => void;
};

function StockEmptyOverlay() {
  return (
    <EmptyState
      title="No stock items"
      description="Add physical items to the catalog to track stock here."
    />
  );
}

export function StockTable({ rows, loading, onRestock, onAdjust }: StockTableProps) {
  const columns: GridColDef<StockRow>[] = [
    {
      field: "item",
      headerName: "Item",
      flex: 1,
      minWidth: 220,
      valueGetter: (_value, row) => row.item.name,
      renderCell: (params) => (
        <Stack spacing={0} sx={{ justifyContent: "center", height: "100%" }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {params.row.item.name}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {params.row.item.sku ?? "No SKU"}
          </Typography>
        </Stack>
      ),
    },
    {
      field: "onHand",
      headerName: "On hand",
      width: 140,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.onHand,
      valueFormatter: (value, row) =>
        formatQuantity(Number(value), ITEM_UNIT_LABEL[(row as StockRow).item.unit]),
    },
    {
      field: "reserved",
      headerName: "Reserved",
      width: 130,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.reserved,
      valueFormatter: (value, row) =>
        formatQuantity(Number(value), ITEM_UNIT_LABEL[(row as StockRow).item.unit]),
    },
    {
      field: "available",
      headerName: "Available",
      width: 140,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.available,
      renderCell: (params) => (
        <Typography
          variant="body2"
          sx={{ fontWeight: 600, color: params.row.available < 0 ? "error.main" : "inherit" }}
        >
          {formatQuantity(params.row.available, ITEM_UNIT_LABEL[params.row.item.unit])}
        </Typography>
      ),
    },
    {
      field: "reorderLevel",
      headerName: "Reorder at",
      width: 120,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.item.reorderLevel,
      valueFormatter: (value, row) =>
        value === null || value === undefined
          ? "—"
          : formatQuantity(Number(value), ITEM_UNIT_LABEL[(row as StockRow).item.unit]),
    },
    {
      field: "state",
      headerName: "State",
      width: 110,
      renderCell: (params) =>
        params.row.low ? (
          <StatusChip label="Low" tone="warning" variant="outlined" />
        ) : (
          <StatusChip label="OK" tone="success" variant="outlined" />
        ),
    },
    {
      field: "actions",
      headerName: "",
      type: "actions",
      width: 170,
      getActions: (params) => [
        <GridActionsCellItem
          key="restock"
          label="Restock"
          icon={
            <Typography variant="caption" sx={{ fontWeight: 700, color: "success.main" }}>
              Restock
            </Typography>
          }
          onClick={() => onRestock(params.row)}
        />,
        <GridActionsCellItem
          key="adjust"
          label="Adjust"
          icon={
            <Typography variant="caption" sx={{ fontWeight: 700, color: "warning.main" }}>
              Adjust
            </Typography>
          }
          onClick={() => onAdjust(params.row)}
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
          getRowId={(row) => row.item.id}
          loading={loading}
          pageSizeOptions={[10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
          disableRowSelectionOnClick
          slots={{ noRowsOverlay: StockEmptyOverlay }}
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
