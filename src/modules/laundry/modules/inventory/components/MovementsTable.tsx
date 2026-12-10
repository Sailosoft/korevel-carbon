"use client";

import Link from "next/link";
import type { Route } from "next";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import type { GridColDef } from "@mui/x-data-grid";
import type { Item, StockMovement } from "../../../db/types";
import { formatDateTime, formatQuantity } from "../../../lib/format";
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
import { StatusChip } from "../../../shared/components/StatusChip";
import { ITEM_UNIT_LABEL } from "../../catalog/types";
import { movementTone, STOCK_MOVEMENT_LABEL } from "../types";

type MovementsTableProps = {
  rows: StockMovement[];
  itemsById: Map<string, Item>;
  orderNumberById: Map<string, string>;
  loading: boolean;
};

function MovementsEmptyState() {
  return (
    <EmptyState
      title="No stock movements"
      description="Restocks, adjustments, service consumption, and sales appear here."
    />
  );
}

const COLUMN_VISIBILITY: ResponsiveColumnVisibility = {
  sm: { orderId: false, allowNegativeOverride: false, note: false },
  md: { allowNegativeOverride: false, note: false },
};

export function MovementsTable({ rows, itemsById, orderNumberById, loading }: MovementsTableProps) {
  const columns: GridColDef<StockMovement>[] = [
    {
      field: "createdAt",
      headerName: "When",
      width: 150,
      valueFormatter: (value) => formatDateTime(value ? String(value) : null),
    },
    {
      field: "itemId",
      headerName: "Item",
      flex: 1,
      minWidth: 170,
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
      width: 140,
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
      width: 120,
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
      width: 140,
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
      width: 90,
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
      width: 180,
      valueFormatter: (value) => (value ? String(value) : "—"),
    },
  ];

  return (
    <ResponsiveDataTable
      rows={rows}
      columns={columns}
      getRowId={(row) => row.id}
      loading={loading}
      emptyState={<MovementsEmptyState />}
      columnVisibility={COLUMN_VISIBILITY}
      height="clamp(360px, calc(100dvh - 320px), 560px)"
      renderMobileCard={(movement) => {
        const item = itemsById.get(movement.itemId);
        const unit = item ? ITEM_UNIT_LABEL[item.unit] : "";
        const orderLabel = movement.orderId
          ? orderNumberById.get(movement.orderId) ?? movement.orderId
          : null;
        return (
          <MobileRecordCard
            primary={item?.name ?? "Unknown item"}
            secondary={formatDateTime(movement.createdAt)}
            status={
              <StatusChip
                label={STOCK_MOVEMENT_LABEL[movement.type]}
                tone={movementTone(movement.type)}
                variant="outlined"
              />
            }
            meta={
              <Stack spacing={0.5}>
                <MobileField
                  label="Quantity"
                  value={`${movement.quantity > 0 ? "+" : ""}${formatQuantity(
                    movement.quantity,
                    unit,
                  )}`}
                  strong
                  tone={movement.quantity < 0 ? "error" : "success"}
                />
                {orderLabel ? (
                  <Stack
                    direction="row"
                    spacing={0.5}
                    sx={{ alignItems: "center", justifyContent: "space-between" }}
                  >
                    <Typography variant="caption" color="text.secondary">
                      Order
                    </Typography>
                    <Box
                      component={Link}
                      href={`/modules/laundry/orders/${movement.orderId}` as Route}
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
                      {orderLabel}
                      <OpenInNewIcon sx={{ fontSize: 14 }} />
                    </Box>
                  </Stack>
                ) : null}
                {movement.note ? (
                  <MobileField label="Note" value={movement.note} tone="muted" />
                ) : null}
              </Stack>
            }
          />
        );
      }}
    />
  );
}
