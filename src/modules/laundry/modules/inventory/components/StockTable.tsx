"use client";

import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import AddCircleOutlinedIcon from "@mui/icons-material/AddCircleOutlined";
import TuneIcon from "@mui/icons-material/Tune";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { formatQuantity } from "../../../lib/format";
import { ClickableCell } from "../../../shared/components/ClickableCell";
import { EmptyState } from "../../../shared/components/EmptyState";
import { GridCell } from "../../../shared/components/GridCell";
import { buildGridAction } from "../../../shared/components/gridActions";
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
        <Stack spacing={0} sx={{ justifyContent: "center", height: "100%", minWidth: 0 }}>
          <ClickableCell onClick={() => onAdjust(params.row)} title="Adjust stock">
            {params.row.item.name}
          </ClickableCell>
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
        <GridCell justify="flex-end">
          <Typography
            variant="body2"
            sx={{ fontWeight: 600, color: params.row.available < 0 ? "error.main" : "inherit" }}
          >
            {formatQuantity(params.row.available, ITEM_UNIT_LABEL[params.row.item.unit])}
          </Typography>
        </GridCell>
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
      align: "center",
      headerAlign: "center",
      renderCell: (params) => (
        <GridCell justify="center">
          {params.row.low ? (
            <StatusChip label="Low" tone="warning" variant="outlined" />
          ) : (
            <StatusChip label="OK" tone="success" variant="outlined" />
          )}
        </GridCell>
      ),
    },
    {
      field: "actions",
      headerName: "",
      type: "actions",
      width: 100,
      align: "center",
      headerAlign: "center",
      getActions: (params) => [
        buildGridAction({
          key: "restock",
          label: "Restock",
          icon: AddCircleOutlinedIcon,
          color: "success.main",
          onClick: () => onRestock(params.row),
        }),
        buildGridAction({
          key: "adjust",
          label: "Adjust",
          icon: TuneIcon,
          color: "warning.main",
          onClick: () => onAdjust(params.row),
        }),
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
