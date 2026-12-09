"use client";

import Box from "@mui/material/Box";
import type { Route } from "next";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import type { PaymentStatus } from "../../../db/types";
import { formatDateTime } from "../../../lib/format";
import { formatMoney } from "../../../lib/money";
import { ClickableCell } from "../../../shared/components/ClickableCell";
import { EmptyState } from "../../../shared/components/EmptyState";
import { GridCell } from "../../../shared/components/GridCell";
import { SectionCard } from "../../../shared/components/SectionCard";
import { StatusChip, type StatusTone } from "../../../shared/components/StatusChip";
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL, type LedgerRow } from "../types";

const STATUS_TONE: Record<PaymentStatus, StatusTone> = {
  Pending: "info",
  Authorized: "info",
  Paid: "success",
  Failed: "error",
  PartiallyRefunded: "warning",
  Refunded: "neutral",
};

type PaymentLedgerTableProps = {
  rows: LedgerRow[];
  loading: boolean;
};

function LedgerEmptyOverlay() {
  return (
    <EmptyState
      title="No payments yet"
      description="Collect a payment from an order to see it in the finance ledger."
    />
  );
}

export function PaymentLedgerTable({ rows, loading }: PaymentLedgerTableProps) {
  const columns: GridColDef<LedgerRow>[] = [
    {
      field: "paidAt",
      headerName: "Paid at",
      width: 170,
      valueGetter: (_value, row) => row.payment.paidAt,
      valueFormatter: (value) => formatDateTime(value ? String(value) : null),
    },
    {
      field: "orderNumber",
      headerName: "Order",
      width: 190,
      valueGetter: (_value, row) => row.orderNumber,
      renderCell: (params) => (
        <ClickableCell
          href={`/modules/laundry/orders/${params.row.payment.orderId}` as Route}
          title="Open order"
        >
          {params.row.orderNumber}
        </ClickableCell>
      ),
    },
    {
      field: "customerName",
      headerName: "Customer",
      flex: 1,
      minWidth: 180,
      valueGetter: (_value, row) => row.customerName,
    },
    {
      field: "method",
      headerName: "Method",
      width: 140,
      valueGetter: (_value, row) => PAYMENT_METHOD_LABEL[row.payment.method],
    },
    {
      field: "amount",
      headerName: "Amount",
      width: 130,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.payment.amount,
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    {
      field: "refunded",
      headerName: "Refunded",
      width: 130,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.refunded,
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    {
      field: "status",
      headerName: "Status",
      width: 160,
      align: "center",
      headerAlign: "center",
      renderCell: (params) => (
        <GridCell justify="center">
          <StatusChip
            label={PAYMENT_STATUS_LABEL[params.row.payment.status]}
            tone={STATUS_TONE[params.row.payment.status]}
            variant="outlined"
          />
        </GridCell>
      ),
    },
    {
      field: "reference",
      headerName: "Reference",
      width: 170,
      valueGetter: (_value, row) => row.payment.transactionReference ?? "",
      valueFormatter: (value) => (value ? String(value) : "—"),
    },
    {
      field: "refundCount",
      headerName: "Refunds",
      width: 100,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.refunds.length,
    },
  ];

  return (
    <SectionCard sx={{ p: 0, overflow: "hidden" }}>
      <Box sx={{ height: 600, width: "100%" }}>
        <DataGrid
          rows={rows}
          columns={columns}
          getRowId={(row) => row.payment.id}
          loading={loading}
          pageSizeOptions={[10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
          disableRowSelectionOnClick
          slots={{ noRowsOverlay: LedgerEmptyOverlay }}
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
