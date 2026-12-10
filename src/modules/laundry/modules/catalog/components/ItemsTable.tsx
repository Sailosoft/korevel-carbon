"use client";

import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";
import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import type { GridColDef } from "@mui/x-data-grid";
import type { Item } from "../../../db/types";
import { formatCount, formatQuantity } from "../../../lib/format";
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
import { StatusChip } from "../../../shared/components/StatusChip";
import { ITEM_UNIT_LABEL } from "../types";
import { isLowStock } from "../services/catalogStats";

type ItemsTableProps = {
  rows: Item[];
  usageCounts: Map<string, number>;
  loading: boolean;
  onEdit: (item: Item) => void;
  onArchive: (item: Item) => void;
  onToggleActive: (item: Item) => void;
};

function ItemsEmptyState() {
  return (
    <EmptyState
      title="No items found"
      description="Add a stock item such as detergent, softener, bags, or hangers."
    />
  );
}

const COLUMN_VISIBILITY: ResponsiveColumnVisibility = {
  sm: { sku: false, reorderLevel: false },
  md: { reorderLevel: false },
};

export function ItemsTable({
  rows,
  usageCounts,
  loading,
  onEdit,
  onArchive,
  onToggleActive,
}: ItemsTableProps) {
  const columns: GridColDef<Item>[] = [
    {
      field: "sku",
      headerName: "SKU",
      width: 90,
      renderCell: (params) => (
        <ClickableCell onClick={() => onEdit(params.row)} title="Open item">
          {params.row.sku ?? "—"}
        </ClickableCell>
      ),
    },
    {
      field: "name",
      headerName: "Item",
      flex: 1,
      minWidth: 140,
      renderCell: (params) => (
        <Stack spacing={0} sx={{ justifyContent: "center", height: "100%", minWidth: 0 }}>
          <ClickableCell onClick={() => onEdit(params.row)} title="Open item">
            {params.row.name}
          </ClickableCell>
          {usageCounts.get(params.row.id) ? (
            <Typography variant="caption" color="text.secondary">
              Used in {usageCounts.get(params.row.id)} recipe(s)
            </Typography>
          ) : null}
        </Stack>
      ),
    },
    {
      field: "unit",
      headerName: "Unit",
      width: 60,
      valueFormatter: (value) => ITEM_UNIT_LABEL[value as Item["unit"]] ?? "—",
    },
    {
      field: "value",
      headerName: "Price",
      width: 90,
      align: "right",
      headerAlign: "right",
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    {
      field: "stockQuantity",
      headerName: "On hand",
      width: 120,
      renderCell: (params) => (
        <GridCell>
          <Typography variant="body2">
            {formatQuantity(params.row.stockQuantity, ITEM_UNIT_LABEL[params.row.unit])}
          </Typography>
          {isLowStock(params.row) ? <StatusChip label="Low" tone="warning" variant="outlined" /> : null}
        </GridCell>
      ),
    },
    {
      field: "reorderLevel",
      headerName: "Reorder at",
      width: 90,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => row.reorderLevel,
      valueFormatter: (value) => (value === null || value === undefined ? "—" : formatCount(Number(value))),
    },
    {
      field: "isActive",
      headerName: "Active",
      width: 80,
      align: "center",
      headerAlign: "center",
      renderCell: (params) => (
        <GridCell justify="center">
          <Switch
            size="small"
            checked={params.row.isActive}
            onChange={() => onToggleActive(params.row)}
            slotProps={{ input: { "aria-label": `Toggle ${params.row.name}` } }}
          />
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
          key: "edit",
          label: "Edit",
          icon: EditOutlinedIcon,
          color: "primary.main",
          onClick: () => onEdit(params.row),
        }),
        buildGridAction({
          key: "archive",
          label: "Archive",
          icon: ArchiveOutlinedIcon,
          color: "error.main",
          onClick: () => onArchive(params.row),
        }),
      ],
    },
  ];

  const mobileActions = (item: Item): MobileAction[] => [
    {
      key: "edit",
      label: "Edit item",
      icon: EditOutlinedIcon,
      color: "primary.main",
      onClick: () => onEdit(item),
    },
    {
      key: "archive",
      label: "Archive item",
      icon: ArchiveOutlinedIcon,
      color: "error.main",
      onClick: () => onArchive(item),
    },
  ];

  return (
    <ResponsiveDataTable
      rows={rows}
      columns={columns}
      getRowId={(row) => row.id}
      loading={loading}
      emptyState={<ItemsEmptyState />}
      columnVisibility={COLUMN_VISIBILITY}
      height="clamp(360px, calc(100dvh - 320px), 560px)"
      renderMobileCard={(item) => (
        <MobileRecordCard
          primary={item.name}
          secondary={item.sku ?? "No SKU"}
          status={
            isLowStock(item) ? (
              <StatusChip label="Low" tone="warning" variant="outlined" />
            ) : (
              <StatusChip label="OK" tone="success" variant="outlined" />
            )
          }
          trailing={
            <Switch
              size="small"
              checked={item.isActive}
              onChange={() => onToggleActive(item)}
              slotProps={{ input: { "aria-label": `Toggle ${item.name}` } }}
            />
          }
          onOpen={() => onEdit(item)}
          actions={mobileActions(item)}
          meta={
            <Stack spacing={0.5}>
              <MobileField
                label="Price"
                value={`${formatMoney(item.value)} / ${ITEM_UNIT_LABEL[item.unit]}`}
                strong
              />
              <MobileField
                label="On hand"
                value={formatQuantity(item.stockQuantity, ITEM_UNIT_LABEL[item.unit])}
                tone={isLowStock(item) ? "warning" : undefined}
              />
              <MobileField
                label="Reorder at"
                value={
                  item.reorderLevel === null
                    ? "—"
                    : formatQuantity(item.reorderLevel, ITEM_UNIT_LABEL[item.unit])
                }
                tone="muted"
              />
              {usageCounts.get(item.id) ? (
                <MobileField
                  label="Used in"
                  value={`${usageCounts.get(item.id)} recipe(s)`}
                  tone="muted"
                />
              ) : null}
            </Stack>
          }
        />
      )}
    />
  );
}
