"use client";

import type { ReactNode } from "react";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import HistoryIcon from "@mui/icons-material/History";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import type { Route } from "next";
import type { GridColDef } from "@mui/x-data-grid";
import { formatDate } from "../../../lib/format";
import { formatMoney } from "../../../lib/money";
import { ClickableCell } from "../../../shared/components/ClickableCell";
import { EmptyState } from "../../../shared/components/EmptyState";
import { GridCell } from "../../../shared/components/GridCell";
import { buildGridAction } from "../../../shared/components/gridActions";
import {
  MobileField,
  MobileRecordCard,
} from "../../../shared/components/MobileRecordCard";
import type { MobileAction } from "../../../shared/components/MobileActionMenu";
import {
  ResponsiveDataTable,
  type ResponsiveColumnVisibility,
} from "../../../shared/components/ResponsiveDataTable";
import { TagChips } from "../../tags/components/TagChips";
import type { OrderListRow } from "../types";
import { OrderStatusChip } from "./OrderChips";

type OrdersTableProps = {
  rows: OrderListRow[];
  loading: boolean;
  onOpen: (row: OrderListRow) => void;
  onHistory: (row: OrderListRow) => void;
  onDelete: (row: OrderListRow) => void;
  selectable?: boolean;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  bulkActions?: (ids: string[], clear: () => void) => ReactNode;
};

function OrdersEmptyState() {
  return (
    <EmptyState
      title="No orders match these filters"
      description="Create a new order to start a laundry job."
    />
  );
}

const COLUMN_VISIBILITY: ResponsiveColumnVisibility = {
  sm: { total: false, paidTotal: false, createdAt: false, tags: false },
  md: { paidTotal: false, createdAt: false },
};

export function OrdersTable({
  rows,
  loading,
  onOpen,
  onHistory,
  onDelete,
  selectable,
  selectedIds,
  onSelectionChange,
  bulkActions,
}: OrdersTableProps) {
  const columns: GridColDef<OrderListRow>[] = [
    {
      field: "orderNumber",
      headerName: "Order",
      width: 150,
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
      minWidth: 140,
      valueGetter: (_value, row) => row.customerName,
    },
    {
      field: "status",
      headerName: "Status",
      width: 105,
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
      width: 100,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.order.total,
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    {
      field: "paidTotal",
      headerName: "Paid",
      width: 105,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.paidTotal,
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    {
      field: "outstanding",
      headerName: "Outstanding",
      width: 105,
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
      width: 115,
      valueGetter: (_value, row) => row.order.createdAt,
      valueFormatter: (value) => formatDate(value ? String(value) : null),
    },
    {
      field: "tags",
      headerName: "Tags",
      width: 170,
      valueGetter: (_value, row) => row.tags.map((tag) => tag.name).join(", "),
      renderCell: (params) => (
        <GridCell>
          <TagChips tags={params.row.tags} max={2} />
        </GridCell>
      ),
    },
    {
      field: "actions",
      headerName: "",
      type: "actions",
      width: 120,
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

  const mobileActions = (row: OrderListRow): MobileAction[] => {
    const deletable = row.order.status === "Draft" || row.order.status === "Cancelled";
    return [
      {
        key: "view",
        label: "View order",
        icon: VisibilityOutlinedIcon,
        color: "primary.main",
        onClick: () => onOpen(row),
      },
      {
        key: "history",
        label: "History",
        icon: HistoryIcon,
        onClick: () => onHistory(row),
      },
      ...(deletable
        ? [
            {
              key: "delete",
              label: "Delete order",
              icon: DeleteOutlineIcon,
              color: "error.main",
              onClick: () => onDelete(row),
            },
          ]
        : []),
    ];
  };

  return (
    <ResponsiveDataTable
      rows={rows}
      columns={columns}
      getRowId={(row) => row.order.id}
      loading={loading}
      emptyState={<OrdersEmptyState />}
      columnVisibility={COLUMN_VISIBILITY}
      height="clamp(360px, calc(100dvh - 320px), 620px)"
      selectable={selectable}
      selectedIds={selectedIds}
      onSelectionChange={onSelectionChange}
      bulkActions={bulkActions}
      renderMobileCard={(row) => (
        <MobileRecordCard
          primary={row.order.orderNumber}
          secondary={row.customerName}
          status={<OrderStatusChip status={row.order.status} />}
          onOpen={() => onOpen(row)}
          actions={mobileActions(row)}
          meta={
            <Stack spacing={0.5}>
              <MobileField label="Total" value={formatMoney(row.order.total)} />
              <MobileField
                label="Outstanding"
                value={formatMoney(row.outstanding)}
                strong
                tone={row.outstanding > 0 ? "warning" : "success"}
              />
              <MobileField
                label="Created"
                value={formatDate(row.order.createdAt)}
              />
              {row.tags.length > 0 ? (
                <TagChips tags={row.tags} max={3} />
              ) : null}
            </Stack>
          }
        />
      )}
    />
  );
}
