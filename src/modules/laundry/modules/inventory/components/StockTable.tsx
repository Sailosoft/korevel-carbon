"use client";

import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import AddCircleOutlinedIcon from "@mui/icons-material/AddCircleOutlined";
import TuneIcon from "@mui/icons-material/Tune";
import RestoreFromTrashOutlinedIcon from "@mui/icons-material/DeleteForeverOutlined";
import type { GridColDef } from "@mui/x-data-grid";
import { formatQuantity } from "../../../lib/format";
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
import { StatusChip } from "../../../shared/components/StatusChip";
import { ITEM_UNIT_LABEL } from "../../catalog/types";
import type { StockRow } from "../types";

type StockTableProps = {
  rows: StockRow[];
  loading: boolean;
  onRestock: (row: StockRow) => void;
  onAdjust: (row: StockRow) => void;
  onWastage?: (row: StockRow) => void;
};

function StockEmptyState() {
  return (
    <EmptyState
      title="No stock items"
      description="Add physical items to the catalog to track stock here."
    />
  );
}

const COLUMN_VISIBILITY: ResponsiveColumnVisibility = {
  sm: { reserved: false, reorderLevel: false },
  md: { reorderLevel: false },
};

export function StockTable({ rows, loading, onRestock, onAdjust, onWastage }: StockTableProps) {
  const columns: GridColDef<StockRow>[] = [
    {
      field: "item",
      headerName: "Item",
      flex: 1,
      minWidth: 180,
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
      width: 120,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.onHand,
      valueFormatter: (value, row) =>
        formatQuantity(Number(value), ITEM_UNIT_LABEL[(row as StockRow).item.unit]),
    },
    {
      field: "reserved",
      headerName: "Reserved",
      width: 110,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.reserved,
      valueFormatter: (value, row) =>
        formatQuantity(Number(value), ITEM_UNIT_LABEL[(row as StockRow).item.unit]),
    },
    {
      field: "available",
      headerName: "Available",
      width: 120,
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
      width: 100,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.item.reorderLevel,
      valueFormatter: (value, row) =>
        value === null || value === undefined
          ? "—"
          : formatQuantity(Number(value), ITEM_UNIT_LABEL[(row as StockRow).item.unit]),
    },
    {
      field: "suggested",
      headerName: "Suggested",
      width: 100,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.suggestedQty ?? 0,
      renderCell: (params) =>
        params.row.low ? (
          <GridCell justify="flex-end">
            <Typography variant="body2" sx={{ fontWeight: 700, color: "warning.main" }}>
              {params.row.suggestedQty ?? 0}
            </Typography>
          </GridCell>
        ) : (
          <GridCell justify="flex-end">
            <Typography variant="caption" color="text.secondary">—</Typography>
          </GridCell>
        ),
    },
    {
      field: "state",
      headerName: "State",
      width: 90,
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
        ...(onWastage
          ? [
              buildGridAction({
                key: "wastage",
                label: "Wastage",
                icon: RestoreFromTrashOutlinedIcon,
                color: "error.main",
                onClick: () => onWastage(params.row),
              }),
            ]
          : []),
      ],
    },
  ];

  const mobileActions = (row: StockRow): MobileAction[] => [
    {
      key: "restock",
      label: "Restock",
      icon: AddCircleOutlinedIcon,
      color: "success.main",
      onClick: () => onRestock(row),
    },
    {
      key: "adjust",
      label: "Adjust stock",
      icon: TuneIcon,
      color: "warning.main",
      onClick: () => onAdjust(row),
    },
    ...(onWastage
      ? [
          {
            key: "wastage",
            label: "Record wastage",
            icon: RestoreFromTrashOutlinedIcon,
            color: "error.main" as const,
            onClick: () => onWastage(row),
          },
        ]
      : []),
  ];

  return (
    <ResponsiveDataTable
      rows={rows}
      columns={columns}
      getRowId={(row) => row.item.id}
      loading={loading}
      emptyState={<StockEmptyState />}
      columnVisibility={COLUMN_VISIBILITY}
      height="clamp(360px, calc(100dvh - 320px), 560px)"
      renderMobileCard={(row) => (
        <MobileRecordCard
          primary={row.item.name}
          secondary={row.item.sku ?? "No SKU"}
          status={
            row.low ? (
              <StatusChip label="Low" tone="warning" variant="outlined" />
            ) : (
              <StatusChip label="OK" tone="success" variant="outlined" />
            )
          }
          onOpen={() => onAdjust(row)}
          actions={mobileActions(row)}
          meta={
            <Stack spacing={0.5}>
              <MobileField
                label="On hand"
                value={formatQuantity(row.onHand, ITEM_UNIT_LABEL[row.item.unit])}
              />
              <MobileField
                label="Available"
                value={formatQuantity(row.available, ITEM_UNIT_LABEL[row.item.unit])}
                strong
                tone={row.available < 0 ? "error" : undefined}
              />
              <MobileField
                label="Reserved"
                value={formatQuantity(row.reserved, ITEM_UNIT_LABEL[row.item.unit])}
                tone="muted"
              />
              <MobileField
                label="Reorder at"
                value={
                  row.item.reorderLevel === null
                    ? "—"
                    : formatQuantity(row.item.reorderLevel, ITEM_UNIT_LABEL[row.item.unit])
                }
                tone="muted"
              />
            </Stack>
          }
        />
      )}
    />
  );
}
