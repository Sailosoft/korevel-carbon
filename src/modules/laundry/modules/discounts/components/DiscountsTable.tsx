"use client";

import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import type { GridColDef } from "@mui/x-data-grid";
import type { Discount } from "../../../db/types";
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
import {
  discountUsageLabel,
  discountValidityLabel,
} from "../services/discountStats";
import {
  DISCOUNT_SCOPE_LABEL,
  type DiscountTargets,
} from "../types";

type DiscountsTableProps = {
  rows: Discount[];
  targets: Map<string, DiscountTargets>;
  loading: boolean;
  onEdit: (discount: Discount) => void;
  onArchive: (discount: Discount) => void;
  onToggleActive: (discount: Discount) => void;
};

function DiscountsEmptyState() {
  return (
    <EmptyState
      title="No discounts"
      description="Create percentage or fixed-amount discounts scoped to orders, lines, services, or items."
    />
  );
}

function discountValueLabel(discount: Discount): string {
  if (discount.type === "Percentage") {
    return `${discount.percentage ?? 0}%`;
  }
  return "Fixed amount";
}

const COLUMN_VISIBILITY: ResponsiveColumnVisibility = {
  sm: { name: false, validity: false, usage: false },
  md: { validity: false, usage: false },
};

export function DiscountsTable({
  rows,
  targets,
  loading,
  onEdit,
  onArchive,
  onToggleActive,
}: DiscountsTableProps) {
  const columns: GridColDef<Discount>[] = [
    {
      field: "code",
      headerName: "Code",
      width: 120,
      renderCell: (params) => (
        <ClickableCell onClick={() => onEdit(params.row)} title="Open discount" weight={700}>
          {params.row.code}
        </ClickableCell>
      ),
    },
    {
      field: "name",
      headerName: "Name",
      flex: 1,
      minWidth: 140,
    },
    {
      field: "type",
      headerName: "Value",
      width: 100,
      valueGetter: (_value, row) => discountValueLabel(row),
    },
    {
      field: "appliesTo",
      headerName: "Scope",
      width: 140,
      valueGetter: (_value, row) => {
        const scope = DISCOUNT_SCOPE_LABEL[row.appliesTo];
        const target = targets.get(row.id);
        if (row.appliesTo === "Service" && target) {
          return `${scope} (${target.serviceIds.length})`;
        }
        if (row.appliesTo === "Item" && target) {
          return `${scope} (${target.itemIds.length})`;
        }
        return scope;
      },
    },
    {
      field: "validity",
      headerName: "Validity",
      width: 180,
      valueGetter: (_value, row) => discountValidityLabel(row),
    },
    {
      field: "usage",
      headerName: "Usage",
      width: 110,
      valueGetter: (_value, row) => discountUsageLabel(row),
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
            slotProps={{ input: { "aria-label": `Toggle ${params.row.code}` } }}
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

  const mobileActions = (discount: Discount): MobileAction[] => [
    {
      key: "edit",
      label: "Edit discount",
      icon: EditOutlinedIcon,
      color: "primary.main",
      onClick: () => onEdit(discount),
    },
    {
      key: "archive",
      label: "Archive discount",
      icon: ArchiveOutlinedIcon,
      color: "error.main",
      onClick: () => onArchive(discount),
    },
  ];

  return (
    <ResponsiveDataTable
      rows={rows}
      columns={columns}
      getRowId={(row) => row.id}
      loading={loading}
      emptyState={<DiscountsEmptyState />}
      columnVisibility={COLUMN_VISIBILITY}
      height="clamp(360px, calc(100dvh - 320px), 600px)"
      renderMobileCard={(discount) => (
        <MobileRecordCard
          primary={`${discount.code} · ${discount.name}`}
          secondary={discountValueLabel(discount)}
          trailing={
            <Switch
              size="small"
              checked={discount.isActive}
              onChange={() => onToggleActive(discount)}
              slotProps={{ input: { "aria-label": `Toggle ${discount.code}` } }}
            />
          }
          onOpen={() => onEdit(discount)}
          actions={mobileActions(discount)}
          meta={
            <Stack spacing={0.5}>
              <MobileField label="Scope" value={DISCOUNT_SCOPE_LABEL[discount.appliesTo]} />
              <MobileField label="Validity" value={discountValidityLabel(discount)} />
              <MobileField label="Usage" value={discountUsageLabel(discount)} tone="muted" />
            </Stack>
          }
        />
      )}
    />
  );
}
