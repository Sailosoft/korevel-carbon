"use client";

import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import type { GridColDef } from "@mui/x-data-grid";
import type { Employee, User } from "../../../db/types";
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

type EmployeesTableProps = {
  rows: Employee[];
  orderCountByEmployee: Map<string, number>;
  linkedUsers: Map<string, User> | undefined;
  loading: boolean;
  onEdit: (employee: Employee) => void;
  onArchive: (employee: Employee) => void;
  onToggleActive: (employee: Employee) => void;
};

function EmployeesEmptyState() {
  return (
    <EmptyState
      title="No employees found"
      description="Add the people who prepare, check, and deliver laundry orders."
    />
  );
}

const COLUMN_VISIBILITY: ResponsiveColumnVisibility = {
  sm: { phone: false, orderCount: false, login: false },
  md: { orderCount: false },
};

export function EmployeesTable({
  rows,
  orderCountByEmployee,
  linkedUsers,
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
      minWidth: 180,
      renderCell: (params) => (
        <ClickableCell onClick={() => onEdit(params.row)} title="Open employee">
          {params.row.name}
        </ClickableCell>
      ),
    },
    {
      field: "role",
      headerName: "Role",
      width: 150,
      valueFormatter: (value) => (value ? String(value) : "—"),
    },
    {
      field: "phone",
      headerName: "Phone",
      width: 140,
      valueFormatter: (value) => (value ? String(value) : "—"),
    },
    {
      field: "login",
      headerName: "Login",
      width: 150,
      valueGetter: (_value, row) => {
        const user = linkedUsers?.get(row.id);
        return user ? `@${user.username}` : "—";
      },
    },
    {
      field: "orderCount",
      headerName: "Assigned orders",
      width: 120,
      align: "right",
      headerAlign: "right",
      valueGetter: (_value, row) => orderCountByEmployee.get(row.id) ?? 0,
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

  const mobileActions = (employee: Employee): MobileAction[] => [
    {
      key: "edit",
      label: "Edit employee",
      icon: EditOutlinedIcon,
      color: "primary.main",
      onClick: () => onEdit(employee),
    },
    {
      key: "archive",
      label: "Archive employee",
      icon: ArchiveOutlinedIcon,
      color: "error.main",
      onClick: () => onArchive(employee),
    },
  ];

  return (
    <ResponsiveDataTable
      rows={rows}
      columns={columns}
      getRowId={(row) => row.id}
      loading={loading}
      emptyState={<EmployeesEmptyState />}
      columnVisibility={COLUMN_VISIBILITY}
      height="clamp(360px, calc(100dvh - 320px), 600px)"
      renderMobileCard={(employee) => {
        const linkedUser = linkedUsers?.get(employee.id);
        return (
          <MobileRecordCard
            primary={employee.name}
            secondary={employee.role ?? "No role set"}
            trailing={
              <Switch
                size="small"
                checked={employee.isActive}
                onChange={() => onToggleActive(employee)}
                slotProps={{ input: { "aria-label": `Toggle ${employee.name}` } }}
              />
            }
            onOpen={() => onEdit(employee)}
            actions={mobileActions(employee)}
            meta={
              <Stack spacing={0.5}>
                <MobileField label="Phone" value={employee.phone ?? "—"} />
                <MobileField
                  label="Login"
                  value={linkedUser ? `@${linkedUser.username}` : "—"}
                  tone="muted"
                />
                <MobileField
                  label="Assigned orders"
                  value={orderCountByEmployee.get(employee.id) ?? 0}
                  tone="muted"
                />
              </Stack>
            }
          />
        );
      }}
    />
  );
}
