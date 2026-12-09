"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import HistoryIcon from "@mui/icons-material/History";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import type { Route } from "next";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { formatDate } from "../../../lib/format";
import { formatMoney } from "../../../lib/money";
import { ClickableCell } from "../../../shared/components/ClickableCell";
import { EmptyState } from "../../../shared/components/EmptyState";
import { GridCell } from "../../../shared/components/GridCell";
import { buildGridAction } from "../../../shared/components/gridActions";
import { SectionCard } from "../../../shared/components/SectionCard";
import type { OrderListRow } from "../types";
import { OrderStatusChip } from "./OrderChips";

type OrdersTableProps = {
  rows: OrderListRow[];
  loading: boolean;
  onOpen: (row: OrderListRow) => void;
  onHistory: (row: OrderListRow) => void;
  onDelete: (row: OrderListRow) => void;
};

function OrdersEmptyOverlay() {
  return (
    <EmptyState
      title="No orders match these filters"
      description="Create a new order to start a laundry job."
    />
  );
}

export function OrdersTable({ rows, loading, onOpen, onHistory, onDelete }: OrdersTableProps) {
  const columns: GridColDef<OrderListRow>[] = [
    {
      field: "orderNumber",
      headerName: "Order",
      width: 190,
      renderCell: (params) => (
        <ClickableCell
          href={`/modules/laundry/orders/${params.row.order.id}` as Route}
          title="Open order"
          weight={700}
        >
          {params.row.order.orderNumber}
        </ClickableCell>
      ),
    },
    {
      field: "customer",
      headerName: "Customer",
      flex: 1,
      minWidth: 180,
      valueGetter: (_value, row) => row.customerName,
    },
    {
      field: "status",
      headerName: "Status",
      width: 140,
      align: "center",
      headerAlign: "center",
      renderCell: (params) => (
        <GridCell justify="center">
          <OrderStatusChip status={params.row.order.status} />
        </GridCell>
      ),
    },
    {
      field: "total",
      headerName: "Total",
      width: 130,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.order.total,
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    {
      field: "paidTotal",
      headerName: "Paid",
      width: 130,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.paidTotal,
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    {
      field: "outstanding",
      headerName: "Outstanding",
      width: 140,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.outstanding,
      renderCell: (params) => (
        <GridCell justify="flex-end">
          <Typography
            variant="body2"
            sx={{ fontWeight: 600, color: params.row.outstanding > 0 ? "warning.main" : "success.main" }}
          >
            {formatMoney(params.row.outstanding)}
          </Typography>
        </GridCell>
      ),
    },
    {
      field: "createdAt",
      headerName: "Created",
      width: 130,
      valueGetter: (_value, row) => row.order.createdAt,
      valueFormatter: (value) => formatDate(value ? String(value) : null),
    },
    {
      field: "actions",
      headerName: "",
      type: "actions",
      width: 140,
      align: "center",
      headerAlign: "center",
      getActions: (params) => {
        const deletable =
          params.row.order.status === "Draft" || params.row.order.status === "Cancelled";
        return [
          buildGridAction({
            key: "view",
            label: "View",
            icon: VisibilityOutlinedIcon,
            color: "primary.main",
            onClick: () => onOpen(params.row),
          }),
          buildGridAction({
            key: "history",
            label: "History",
            icon: HistoryIcon,
            color: "text.secondary",
            onClick: () => onHistory(params.row),
          }),
          ...(deletable
            ? [
                buildGridAction({
                  key: "delete",
                  label: "Delete",
                  icon: DeleteOutlineIcon,
                  color: "error.main",
                  onClick: () => onDelete(params.row),
                }),
              ]
            : []),
        ];
      },
    },
  ];

  return (
    <SectionCard sx={{ p: 0, overflow: "hidden" }}>
      <Box sx={{ height: 620, width: "100%" }}>
        <DataGrid
          rows={rows}
          columns={columns}
          getRowId={(row) => row.order.id}
          loading={loading}
          pageSizeOptions={[10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
          disableRowSelectionOnClick
          slots={{ noRowsOverlay: OrdersEmptyOverlay }}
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
