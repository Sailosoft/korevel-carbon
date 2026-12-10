"use client";

import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import type { GridColDef } from "@mui/x-data-grid";
import type { Service } from "../../../db/types";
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

type ServicesTableProps = {
  rows: Service[];
  consumableCounts: Map<string, number>;
  loading: boolean;
  onEdit: (service: Service) => void;
  onArchive: (service: Service) => void;
  onToggleActive: (service: Service) => void;
};

function ServicesEmptyState() {
  return (
    <EmptyState
      title="No services found"
      description="Add a service such as wash, dry, fold, or dry clean."
    />
  );
}

const COLUMN_VISIBILITY: ResponsiveColumnVisibility = {
  sm: { sku: false, estimatedMinutes: false, recipe: false },
  md: { estimatedMinutes: false, recipe: false },
};

export function ServicesTable({
  rows,
  consumableCounts,
  loading,
  onEdit,
  onArchive,
  onToggleActive,
}: ServicesTableProps) {
  const columns: GridColDef<Service>[] = [
    {
      field: "sku",
      headerName: "SKU",
      width: 110,
      renderCell: (params) => (
        <ClickableCell onClick={() => onEdit(params.row)} title="Open service">
          {params.row.sku ?? "—"}
        </ClickableCell>
      ),
    },
    {
      field: "name",
      headerName: "Service",
      flex: 1,
      minWidth: 180,
      renderCell: (params) => (
        <ClickableCell onClick={() => onEdit(params.row)} title="Open service">
          {params.row.name}
        </ClickableCell>
      ),
    },
    {
      field: "value",
      headerName: "Price",
      width: 105,
      align: "right",
      headerAlign: "right",
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    {
      field: "estimatedMinutes",
      headerName: "Duration",
      width: 100,
      align: "right",
      headerAlign: "right",
      valueFormatter: (value) => (value === null || value === undefined ? "—" : `${value} min`),
    },
    {
      field: "recipe",
      headerName: "Recipe",
      width: 90,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => consumableCounts.get(row.id) ?? 0,
      valueFormatter: (value) => `${value ?? 0} item(s)`,
    },
    {
      field: "isActive",
      headerName: "Active",
      width: 90,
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

  const mobileActions = (service: Service): MobileAction[] => [
    {
      key: "edit",
      label: "Edit service",
      icon: EditOutlinedIcon,
      color: "primary.main",
      onClick: () => onEdit(service),
    },
    {
      key: "archive",
      label: "Archive service",
      icon: ArchiveOutlinedIcon,
      color: "error.main",
      onClick: () => onArchive(service),
    },
  ];

  return (
    <ResponsiveDataTable
      rows={rows}
      columns={columns}
      getRowId={(row) => row.id}
      loading={loading}
      emptyState={<ServicesEmptyState />}
      columnVisibility={COLUMN_VISIBILITY}
      height="clamp(360px, calc(100dvh - 320px), 560px)"
      renderMobileCard={(service) => (
        <MobileRecordCard
          primary={service.name}
          secondary={service.sku ?? "No SKU"}
          onOpen={() => onEdit(service)}
          actions={mobileActions(service)}
          trailing={
            <Switch
              size="small"
              checked={service.isActive}
              onChange={() => onToggleActive(service)}
              slotProps={{ input: { "aria-label": `Toggle ${service.name}` } }}
            />
          }
          meta={
            <Stack spacing={0.5}>
              <MobileField label="Price" value={formatMoney(service.value)} strong />
              <MobileField
                label="Duration"
                value={
                  service.estimatedMinutes === null ? "—" : `${service.estimatedMinutes} min`
                }
                tone="muted"
              />
              <MobileField
                label="Recipe"
                value={`${consumableCounts.get(service.id) ?? 0} item(s)`}
                tone="muted"
              />
            </Stack>
          }
        />
      )}
    />
  );
}
