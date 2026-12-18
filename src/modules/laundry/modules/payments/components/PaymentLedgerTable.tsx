"use client";

import Link from "next/link";
import type { Route } from "next";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import type { GridColDef } from "@mui/x-data-grid";
import type { PaymentStatus } from "../../../db/types";
import { formatDateTime } from "../../../lib/format";
import { formatMoney } from "../../../lib/money";
import { ClickableCell } from "../../../shared/components/ClickableCell";
import { EmptyState } from "../../../shared/components/EmptyState";
import { GridCell } from "../../../shared/components/GridCell";
import {
  MobileField,
  MobileRecordCard,
} from "../../../shared/components/MobileRecordCard";
import {
  ResponsiveDataTable,
  type ResponsiveColumnVisibility,
} from "../../../shared/components/ResponsiveDataTable";
import { StatusChip, type StatusTone } from "../../../shared/components/StatusChip";
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL, type LedgerRow } from "../types";

const STATUS_TONE: Record<PaymentStatus, StatusTone> = {
  Pending: "info",
  Authorized: "info",
  Paid: "success",
  Failed: "error",
  PartiallyRefunded: "warning",
  Refunded: "neutral",
  Voided: "neutral",
};

type PaymentLedgerTableProps = {
  rows: LedgerRow[];
  loading: boolean;
};

function LedgerEmptyState() {
  return (
    <EmptyState
      title="No payments yet"
      description="Collect a payment from an order to see it in the finance ledger."
    />
  );
}

const COLUMN_VISIBILITY: ResponsiveColumnVisibility = {
  sm: {
    customerName: false,
    method: false,
    refunded: false,
    reference: false,
    refundCount: false,
  },
  md: {
    method: false,
    refunded: false,
    reference: false,
    refundCount: false,
  },
};

export function PaymentLedgerTable({ rows, loading }: PaymentLedgerTableProps) {
  const columns: GridColDef<LedgerRow>[] = [
    {
      field: "paidAt",
      headerName: "Paid at",
      width: 150,
      valueGetter: (_value, row) => row.payment.paidAt,
      valueFormatter: (value) => formatDateTime(value ? String(value) : null),
    },
    {
      field: "orderNumber",
      headerName: "Order",
      width: 150,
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
      minWidth: 160,
      valueGetter: (_value, row) => row.customerName,
    },
    {
      field: "method",
      headerName: "Method",
      width: 120,
      valueGetter: (_value, row) => PAYMENT_METHOD_LABEL[row.payment.method],
    },
    {
      field: "amount",
      headerName: "Amount",
      width: 100,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.payment.amount,
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    {
      field: "refunded",
      headerName: "Refunded",
      width: 100,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.refunded,
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    {
      field: "status",
      headerName: "Status",
      width: 120,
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
      width: 150,
      valueGetter: (_value, row) => row.payment.transactionReference ?? "",
      valueFormatter: (value) => (value ? String(value) : "—"),
    },
    {
      field: "refundCount",
      headerName: "Refunds",
      width: 90,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.refunds.length,
    },
  ];

  return (
    <ResponsiveDataTable
      rows={rows}
      columns={columns}
      getRowId={(row) => row.payment.id}
      loading={loading}
      emptyState={<LedgerEmptyState />}
      columnVisibility={COLUMN_VISIBILITY}
      height="clamp(360px, calc(100dvh - 320px), 600px)"
      renderMobileCard={(row) => (
        <MobileRecordCard
          primary={row.orderNumber}
          secondary={row.customerName}
          status={
            <StatusChip
              label={PAYMENT_STATUS_LABEL[row.payment.status]}
              tone={STATUS_TONE[row.payment.status]}
              variant="outlined"
            />
          }
          meta={
            <Stack spacing={0.5}>
              <MobileField label="Amount" value={formatMoney(row.payment.amount)} strong />
              <MobileField label="Refunded" value={formatMoney(row.refunded)} tone="muted" />
              <MobileField
                label="Method"
                value={PAYMENT_METHOD_LABEL[row.payment.method]}
                tone="muted"
              />
              <MobileField
                label="Paid at"
                value={formatDateTime(row.payment.paidAt)}
                tone="muted"
              />
              {row.payment.transactionReference ? (
                <MobileField
                  label="Reference"
                  value={row.payment.transactionReference}
                  tone="muted"
                />
              ) : null}
              <Stack
                direction="row"
                sx={{ justifyContent: "space-between", alignItems: "center" }}
              >
                <Typography variant="caption" color="text.secondary">
                  Order
                </Typography>
                <Box
                  component={Link}
                  href={`/modules/laundry/orders/${row.payment.orderId}` as Route}
                  sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 0.5,
                    color: "primary.main",
                    fontSize: 13,
                    fontWeight: 600,
                    textDecoration: "none",
                    "&:hover": { textDecoration: "underline" },
                  }}
                >
                  {row.orderNumber}
                  <OpenInNewIcon sx={{ fontSize: 14 }} />
                </Box>
              </Stack>
            </Stack>
          }
        />
      )}
    />
  );
}
