"use client";

import Box from "@mui/material/Box";
import Switch from "@mui/material/Switch";
import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import type { Employee } from "../../../db/types";
import { ClickableCell } from "../../../shared/components/ClickableCell";
import { EmptyState } from "../../../shared/components/EmptyState";
import { GridCell } from "../../../shared/components/GridCell";
import { buildGridAction } from "../../../shared/components/gridActions";
import { SectionCard } from "../../../shared/components/SectionCard";

type EmployeesTableProps = {
  rows: Employee[];
  orderCountByEmployee: Map<string, number>;
  loading: boolean;
  onEdit: (employee: Employee) => void;
  onArchive: (employee: Employee) => void;
  onToggleActive: (employee: Employee) => void;
};

function EmployeesEmptyOverlay() {
  return (
    <EmptyState
      title="No employees found"
      description="Add the people who prepare, check, and deliver laundry orders."
    />
  );
}

export function EmployeesTable({
  rows,
  orderCountByEmployee,
  loading,
  onEdit,
  onArchive,
  onToggleActive,
}: EmployeesTableProps) {
  const columns: GridColDef<Employee>[] = [
    {
      field: "name",
      headerName: "Employee",
      flex: 1,
      minWidth: 220,
      renderCell: (params) => (
        <ClickableCell onClick={() => onEdit(params.row)} title="Open employee">
          {params.row.name}
        </ClickableCell>
      ),
    },
    {
      field: "role",
      headerName: "Role",
      width: 180,
      valueFormatter: (value) => (value ? String(value) : "—"),
    },
    {
      field: "phone",
      headerName: "Phone",
      width: 160,
      valueFormatter: (value) => (value ? String(value) : "—"),
    },
    {
      field: "orderCount",
      headerName: "Assigned orders",
      width: 140,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => orderCountByEmployee.get(row.id) ?? 0,
    },
    {
      field: "isActive",
      headerName: "Active",
      width: 100,
      align: "center",
      headerAlign: "center",
      renderCell: (params) => (
        <GridCell justify="center">
          <Switch
            size="small"
            checked={params.row.isActive}
            onChange={() => onToggleActive(params.row)}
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
          slots={{ noRowsOverlay: EmployeesEmptyOverlay }}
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
