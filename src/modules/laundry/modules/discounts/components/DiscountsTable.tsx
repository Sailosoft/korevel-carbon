"use client";

import Box from "@mui/material/Box";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";
import {
  DataGrid,
  GridActionsCellItem,
  type GridColDef,
} from "@mui/x-data-grid";
import type { Discount } from "../../../db/types";
import { EmptyState } from "../../../shared/components/EmptyState";
import { SectionCard } from "../../../shared/components/SectionCard";
import {
  discountUsageLabel,
  discountValidityLabel,
} from "../services/discountStats";
import {
  DISCOUNT_SCOPE_LABEL,
  DISCOUNT_TYPE_LABEL,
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

function DiscountsEmptyOverlay() {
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
      width: 140,
      renderCell: (params) => (
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {params.row.code}
        </Typography>
      ),
    },
    {
      field: "name",
      headerName: "Name",
      flex: 1,
      minWidth: 180,
    },
    {
      field: "type",
      headerName: "Value",
      width: 130,
      valueGetter: (_value, row) => discountValueLabel(row),
    },
    {
      field: "appliesTo",
      headerName: "Scope",
      width: 190,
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
      width: 200,
      valueGetter: (_value, row) => discountValidityLabel(row),
    },
    {
      field: "usage",
      headerName: "Usage",
      width: 120,
      valueGetter: (_value, row) => discountUsageLabel(row),
    },
    {
      field: "isActive",
      headerName: "Active",
      width: 100,
      renderCell: (params) => (
        <Switch
          size="small"
          checked={params.row.isActive}
          onChange={() => onToggleActive(params.row)}
        />
      ),
    },
    {
      field: "actions",
      headerName: "",
      type: "actions",
      width: 150,
      getActions: (params) => [
        <GridActionsCellItem
          key="edit"
          label="Edit"
          icon={
            <Typography variant="caption" sx={{ fontWeight: 700, color: "primary.main" }}>
              Edit
            </Typography>
          }
          onClick={() => onEdit(params.row)}
        />,
        <GridActionsCellItem
          key="archive"
          label="Archive"
          icon={
            <Typography variant="caption" sx={{ fontWeight: 700, color: "error.main" }}>
              Archive
            </Typography>
          }
          onClick={() => onArchive(params.row)}
        />,
      ],
    },
  ];

  return (
    <SectionCard sx={{ p: 0, overflow: "hidden" }}>
      <Box sx={{ height: 600, width: "100%" }}>
        <DataGrid
          rows={rows}
          columns={columns}
          loading={loading}
          pageSizeOptions={[10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
          disableRowSelectionOnClick
          slots={{ noRowsOverlay: DiscountsEmptyOverlay }}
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
