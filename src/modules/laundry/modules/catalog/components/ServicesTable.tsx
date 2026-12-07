"use client";

import Box from "@mui/material/Box";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";
import {
  DataGrid,
  GridActionsCellItem,
  type GridColDef,
} from "@mui/x-data-grid";
import type { Service } from "../../../db/types";
import { formatMoney } from "../../../lib/money";
import { EmptyState } from "../../../shared/components/EmptyState";
import { SectionCard } from "../../../shared/components/SectionCard";

type ServicesTableProps = {
  rows: Service[];
  consumableCounts: Map<string, number>;
  loading: boolean;
  onEdit: (service: Service) => void;
  onArchive: (service: Service) => void;
  onToggleActive: (service: Service) => void;
};

function ServicesEmptyOverlay() {
  return (
    <EmptyState
      title="No services found"
      description="Add a service such as wash, dry, fold, or dry clean."
    />
  );
}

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
      width: 130,
      valueFormatter: (value) => (value ? String(value) : "—"),
    },
    {
      field: "name",
      headerName: "Service",
      flex: 1,
      minWidth: 220,
      renderCell: (params) => (
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {params.row.name}
        </Typography>
      ),
    },
    {
      field: "value",
      headerName: "Price",
      width: 130,
      align: "right",
      headerAlign: "right",
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    {
      field: "estimatedMinutes",
      headerName: "Duration",
      width: 120,
      align: "right",
      headerAlign: "right",
      valueFormatter: (value) => (value === null || value === undefined ? "—" : `${value} min`),
    },
    {
      field: "recipe",
      headerName: "Recipe",
      width: 100,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => consumableCounts.get(row.id) ?? 0,
      valueFormatter: (value) => `${value ?? 0} item(s)`,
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
      width: 140,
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
      <Box sx={{ height: 560, width: "100%" }}>
        <DataGrid
          rows={rows}
          columns={columns}
          loading={loading}
          pageSizeOptions={[10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
          disableRowSelectionOnClick
          slots={{ noRowsOverlay: ServicesEmptyOverlay }}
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
