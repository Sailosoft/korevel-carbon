"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import {
  DataGrid,
  GridActionsCellItem,
  type GridColDef,
} from "@mui/x-data-grid";
import { formatDate } from "../../../lib/format";
import { formatMoney } from "../../../lib/money";
import { EmptyState } from "../../../shared/components/EmptyState";
import { SectionCard } from "../../../shared/components/SectionCard";
import type { OrderListRow } from "../types";
import { OrderStatusChip } from "./OrderChips";

type OrdersTableProps = {
  rows: OrderListRow[];
  loading: boolean;
  onOpen: (row: OrderListRow) => void;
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

export function OrdersTable({ rows, loading, onOpen, onDelete }: OrdersTableProps) {
  const columns: GridColDef<OrderListRow>[] = [
    {
      field: "orderNumber",
      headerName: "Order",
      width: 180,
      renderCell: (params) => (
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {params.row.order.orderNumber}
        </Typography>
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
      width: 130,
      renderCell: (params) => <OrderStatusChip status={params.row.order.status} />,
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
        <Typography
          variant="body2"
          sx={{ fontWeight: 600, color: params.row.outstanding > 0 ? "warning.main" : "success.main" }}
        >
          {formatMoney(params.row.outstanding)}
        </Typography>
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
      width: 160,
      getActions: (params) => {
        const deletable =
          params.row.order.status === "Draft" || params.row.order.status === "Cancelled";
        return [
          <GridActionsCellItem
            key="open"
            label="Open"
            icon={
              <Typography variant="caption" sx={{ fontWeight: 700, color: "primary.main" }}>
                Open
              </Typography>
            }
            onClick={() => onOpen(params.row)}
          />,
          ...(deletable
            ? [
                <GridActionsCellItem
                  key="delete"
                  label="Delete"
                  icon={
                    <Typography variant="caption" sx={{ fontWeight: 700, color: "error.main" }}>
                      Delete
                    </Typography>
                  }
                  onClick={() => onDelete(params.row)}
                />,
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
