"use client";

import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import GroupAddOutlinedIcon from "@mui/icons-material/GroupAddOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import TuneIcon from "@mui/icons-material/Tune";
import type { Route } from "next";
import type { GridColDef } from "@mui/x-data-grid";
import Chip from "@mui/material/Chip";
import { formatDateTime } from "../../../lib/format";
import { isLineOverdue, timeRemainingLabel } from "../../../lib/eta";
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
import { EmployeeChips } from "../../employees/components/EmployeeChips";
import { LineStatusChip } from "../../orders/components/OrderChips";
import { LINE_TYPE_LABEL } from "../../orders/types";
import { TagChips } from "../../tags/components/TagChips";
import type { FulfillmentRow } from "../types";

type FulfillmentTableProps = {
  rows: FulfillmentRow[];
  loading: boolean;
  onSetStatus: (row: FulfillmentRow) => void;
  onAssign: (row: FulfillmentRow) => void;
  onOpenOrder: (row: FulfillmentRow) => void;
};

function FulfillmentEmptyState() {
  return (
    <EmptyState
      title="No tasks to fulfil"
      description="Confirmed orders with lines still in progress appear here."
    />
  );
}

const COLUMN_VISIBILITY: ResponsiveColumnVisibility = {
  sm: { customerName: false, employees: false, tags: false, updatedAt: false },
  md: { employees: false, updatedAt: false },
};

export function FulfillmentTable({
  rows,
  loading,
  onSetStatus,
  onAssign,
  onOpenOrder,
}: FulfillmentTableProps) {
  const columns: GridColDef<FulfillmentRow>[] = [
    {
      field: "orderNumber",
      headerName: "Order",
      width: 145,
      valueGetter: (_value, row) => row.order.orderNumber,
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
      field: "customerName",
      headerName: "Customer",
      width: 145,
      valueGetter: (_value, row) => row.customerName,
    },
    {
      field: "line",
      headerName: "Task / line",
      flex: 1,
      minWidth: 170,
      valueGetter: (_value, row) => row.line.description,
      renderCell: (params) => (
        <Stack spacing={0} sx={{ justifyContent: "center", height: "100%", minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
            {params.row.line.description}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {LINE_TYPE_LABEL[params.row.line.lineType]} · qty {params.row.line.count}
          </Typography>
        </Stack>
      ),
    },
    {
      field: "status",
      headerName: "Status",
      width: 105,
      align: "center",
      headerAlign: "center",
      renderCell: (params) => (
        <GridCell justify="center">
          <LineStatusChip status={params.row.line.status} />
        </GridCell>
      ),
    },
    {
      field: "employees",
      headerName: "Line employees",
      width: 180,
      valueGetter: (_value, row) => row.employees.map((employee) => employee.name).join(", "),
      renderCell: (params) => (
        <GridCell>
          <EmployeeChips employees={params.row.employees} max={3} />
        </GridCell>
      ),
    },
    {
      field: "due",
      headerName: "ETA",
      width: 155,
      valueGetter: (_value, row) => timeRemainingLabel(row.line.dueAt) ?? "—",
      renderCell: (params) => {
        const overdue = isLineOverdue(params.row.line);
        const label = timeRemainingLabel(params.row.line.dueAt);
        return (
          <GridCell>
            {label ? (
              <Chip
                size="small"
                variant="outlined"
                color={overdue ? "error" : "default"}
                label={label}
              />
            ) : (
              <Typography variant="caption" color="text.secondary">—</Typography>
            )}
          </GridCell>
        );
      },
    },
    {
      field: "tags",
      headerName: "Tags",
      width: 160,
      valueGetter: (_value, row) => row.tags.map((tag) => tag.name).join(", "),
      renderCell: (params) => (
        <GridCell>
          <TagChips tags={params.row.tags} max={2} />
        </GridCell>
      ),
    },
    {
      field: "updatedAt",
      headerName: "Updated",
      width: 140,
      valueGetter: (_value, row) => row.line.updatedAt,
      valueFormatter: (value) => formatDateTime(value ? String(value) : null),
    },
    {
      field: "actions",
      headerName: "",
      type: "actions",
      width: 120,
      align: "center",
      headerAlign: "center",
      getActions: (params) => [
        buildGridAction({
          key: "status",
          label: "Set status",
          icon: TuneIcon,
          color: "primary.main",
          onClick: () => onSetStatus(params.row),
        }),
        buildGridAction({
          key: "assign",
          label: "Assign line employees",
          icon: GroupAddOutlinedIcon,
          color: "warning.main",
          onClick: () => onAssign(params.row),
        }),
        buildGridAction({
          key: "open",
          label: "Open order",
          icon: OpenInNewIcon,
          color: "text.secondary",
          onClick: () => onOpenOrder(params.row),
        }),
      ],
    },
  ];

  const mobileActions = (row: FulfillmentRow): MobileAction[] => [
    {
      key: "status",
      label: "Set status",
      icon: TuneIcon,
      color: "primary.main",
      onClick: () => onSetStatus(row),
    },
    {
      key: "assign",
      label: "Assign line employees",
      icon: GroupAddOutlinedIcon,
      color: "warning.main",
      onClick: () => onAssign(row),
    },
    {
      key: "open",
      label: "Open order",
      icon: OpenInNewIcon,
      onClick: () => onOpenOrder(row),
    },
  ];

  return (
    <ResponsiveDataTable
      rows={rows}
      columns={columns}
      getRowId={(row) => `${row.order.id}-${row.line.id}`}
      loading={loading}
      emptyState={<FulfillmentEmptyState />}
      columnVisibility={COLUMN_VISIBILITY}
      height="clamp(360px, calc(100dvh - 320px), 620px)"
      renderMobileCard={(row) => (
        <MobileRecordCard
          primary={row.order.orderNumber}
          secondary={row.customerName}
          status={<LineStatusChip status={row.line.status} />}
          onOpen={() => onOpenOrder(row)}
          actions={mobileActions(row)}
          meta={
            <Stack spacing={0.75}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {row.line.description}
              </Typography>
              <MobileField
                label="Type"
                value={`${LINE_TYPE_LABEL[row.line.lineType]} · qty ${row.line.count}`}
                tone="muted"
              />
              <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap", rowGap: 0.5 }}>
                <EmployeeChips employees={row.employees} max={3} />
              </Stack>
              {row.tags.length > 0 ? <TagChips tags={row.tags} max={3} /> : null}
              <MobileField
                label="Updated"
                value={formatDateTime(row.line.updatedAt)}
                tone="muted"
              />
            </Stack>
          }
        />
      )}
    />
  );
}
