"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import type { Route } from "next";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import type { Item, StockMovement } from "../../../db/types";
import { formatDateTime, formatQuantity } from "../../../lib/format";
import { ClickableCell } from "../../../shared/components/ClickableCell";
import { EmptyState } from "../../../shared/components/EmptyState";
import { GridCell } from "../../../shared/components/GridCell";
import { SectionCard } from "../../../shared/components/SectionCard";
import { StatusChip } from "../../../shared/components/StatusChip";
import { ITEM_UNIT_LABEL } from "../../catalog/types";
import { movementTone, STOCK_MOVEMENT_LABEL } from "../types";

type MovementsTableProps = {
  rows: StockMovement[];
  itemsById: Map<string, Item>;
  orderNumberById: Map<string, string>;
  loading: boolean;
};

function MovementsEmptyOverlay() {
  return (
    <EmptyState
      title="No stock movements"
      description="Restocks, adjustments, service consumption, and sales appear here."
    />
  );
}

export function MovementsTable({ rows, itemsById, orderNumberById, loading }: MovementsTableProps) {
  const columns: GridColDef<StockMovement>[] = [
    {
      field: "createdAt",
      headerName: "When",
      width: 170,
      valueFormatter: (value) => formatDateTime(value ? String(value) : null),
    },
    {
      field: "itemId",
      headerName: "Item",
      flex: 1,
      minWidth: 200,
      valueGetter: (_value, row) => itemsById.get(row.itemId)?.name ?? "Unknown item",
      renderCell: (params) => {
        const item = itemsById.get(params.row.itemId);
        return (
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {item?.name ?? "Unknown item"}
          </Typography>
        );
      },
    },
    {
      field: "type",
      headerName: "Type",
      width: 180,
      align: "center",
      headerAlign: "center",
      renderCell: (params) => (
        <GridCell justify="center">
          <StatusChip
            label={STOCK_MOVEMENT_LABEL[params.row.type]}
            tone={movementTone(params.row.type)}
            variant="outlined"
          />
        </GridCell>
      ),
    },
    {
      field: "quantity",
      headerName: "Quantity",
      width: 150,
      align: "right",
      headerAlign: "right",
      renderCell: (params) => {
        const item = itemsById.get(params.row.itemId);
        const unit = item ? ITEM_UNIT_LABEL[item.unit] : "";
        return (
          <GridCell justify="flex-end">
            <Typography
              variant="body2"
              sx={{
                fontWeight: 700,
                color: params.row.quantity < 0 ? "error.main" : "success.main",
              }}
            >
              {params.row.quantity > 0 ? "+" : ""}
              {formatQuantity(params.row.quantity, unit)}
            </Typography>
          </GridCell>
        );
      },
    },
    {
      field: "orderId",
      headerName: "Order",
      width: 180,
      valueGetter: (_value, row) => (row.orderId ? orderNumberById.get(row.orderId) ?? row.orderId : ""),
      renderCell: (params) => {
        if (!params.row.orderId) {
          return (
            <Typography variant="caption" color="text.secondary">
              —
            </Typography>
          );
        }
        return (
          <ClickableCell href={`/modules/laundry/orders/${params.row.orderId}` as Route} title="Open order">
            {orderNumberById.get(params.row.orderId) ?? params.row.orderId}
          </ClickableCell>
        );
      },
    },
    {
      field: "allowNegativeOverride",
      headerName: "Override",
      width: 100,
      renderCell: (params) =>
        params.row.allowNegativeOverride ? (
          <StatusChip label="Yes" tone="warning" variant="outlined" />
        ) : (
          <Typography variant="caption" color="text.secondary">
            —
          </Typography>
        ),
    },
    {
      field: "note",
      headerName: "Note",
      width: 200,
      valueFormatter: (value) => (value ? String(value) : "—"),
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
          slots={{ noRowsOverlay: MovementsEmptyOverlay }}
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
