"use client";

import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import GroupAddOutlinedIcon from "@mui/icons-material/GroupAddOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import TuneIcon from "@mui/icons-material/Tune";
import type { Route } from "next";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { formatDateTime } from "../../../lib/format";
import { ClickableCell } from "../../../shared/components/ClickableCell";
import { EmptyState } from "../../../shared/components/EmptyState";
import { GridCell } from "../../../shared/components/GridCell";
import { buildGridAction } from "../../../shared/components/gridActions";
import { SectionCard } from "../../../shared/components/SectionCard";
import { EmployeeChips } from "../../employees/components/EmployeeChips";
import { LineStatusChip } from "../../orders/components/OrderChips";
import { LINE_TYPE_LABEL } from "../../orders/types";
import type { FulfillmentRow } from "../types";

type FulfillmentTableProps = {
  rows: FulfillmentRow[];
  loading: boolean;
  onSetStatus: (row: FulfillmentRow) => void;
  onAssign: (row: FulfillmentRow) => void;
  onOpenOrder: (row: FulfillmentRow) => void;
};

function FulfillmentEmptyOverlay() {
  return (
    <EmptyState
      title="No tasks to fulfil"
      description="Confirmed orders with lines still in progress appear here."
    />
  );
}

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
      width: 190,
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
      width: 180,
      valueGetter: (_value, row) => row.customerName,
    },
    {
      field: "line",
      headerName: "Task / line",
      flex: 1,
      minWidth: 240,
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
      width: 140,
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
      headerName: "Assigned team",
      width: 240,
      valueGetter: (_value, row) => row.employees.map((employee) => employee.name).join(", "),
      renderCell: (params) => (
        <GridCell>
          <EmployeeChips employees={params.row.employees} max={3} />
        </GridCell>
      ),
    },
    {
      field: "updatedAt",
      headerName: "Updated",
      width: 170,
      valueGetter: (_value, row) => row.line.updatedAt,
      valueFormatter: (value) => formatDateTime(value ? String(value) : null),
    },
    {
      field: "actions",
      headerName: "",
      type: "actions",
      width: 130,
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
          label: "Assign team",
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

  return (
    <SectionCard sx={{ p: 0, overflow: "hidden" }}>
      <Box sx={{ height: 620, width: "100%" }}>
        <DataGrid
          rows={rows}
          columns={columns}
          getRowId={(row) => `${row.order.id}-${row.line.id}`}
          loading={loading}
          pageSizeOptions={[10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
          disableRowSelectionOnClick
          slots={{ noRowsOverlay: FulfillmentEmptyOverlay }}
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
