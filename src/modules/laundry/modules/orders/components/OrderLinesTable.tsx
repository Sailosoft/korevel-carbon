"use client";

import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import {
  DataGrid,
  GridActionsCellItem,
  type GridColDef,
} from "@mui/x-data-grid";
import type { Order, OrderLine, OrderLineStatus } from "../../../db/types";
import { formatCount } from "../../../lib/format";
import { formatMoney } from "../../../lib/money";
import { EmptyState } from "../../../shared/components/EmptyState";
import { SectionCard } from "../../../shared/components/SectionCard";
import { StatusChip } from "../../../shared/components/StatusChip";
import { LINE_TYPE_LABEL, nextLineStatus } from "../types";
import { LineStatusChip } from "./OrderChips";

type OrderLinesTableProps = {
  order: Order;
  lines: OrderLine[];
  onEdit: (line: OrderLine) => void;
  onRemove: (line: OrderLine) => void;
  onAdvance: (line: OrderLine, target: OrderLineStatus) => void;
  onCancelLine: (line: OrderLine) => void;
};

const ADVANCE_LABEL: Partial<Record<OrderLineStatus, string>> = {
  InProgress: "Start",
  Ready: "Mark ready",
  Delivered: "Deliver",
};

function LinesEmptyOverlay() {
  return (
    <EmptyState
      title="No lines yet"
      description="Add a service, an item add-on, or a custom line to this draft order."
    />
  );
}

export function OrderLinesTable({
  order,
  lines,
  onEdit,
  onRemove,
  onAdvance,
  onCancelLine,
}: OrderLinesTableProps) {
  const columns: GridColDef<OrderLine>[] = [
    {
      field: "lineType",
      headerName: "Type",
      width: 100,
      valueFormatter: (value) => LINE_TYPE_LABEL[value as OrderLine["lineType"]] ?? "—",
    },
    {
      field: "description",
      headerName: "Description",
      flex: 1,
      minWidth: 200,
      renderCell: (params) => (
        <Stack spacing={0} sx={{ justifyContent: "center", height: "100%" }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {params.row.description}
          </Typography>
          {params.row.consumptionPostedAt ? (
            <Typography variant="caption" color="text.secondary">
              Stock posted {new Date(params.row.consumptionPostedAt).toLocaleDateString("en-GB")}
            </Typography>
          ) : null}
        </Stack>
      ),
    },
    {
      field: "count",
      headerName: "Count",
      width: 80,
      align: "right",
      headerAlign: "right",
      valueFormatter: (value) => formatCount(Number(value)),
    },
    {
      field: "unitPriceSnapshot",
      headerName: "Unit price",
      width: 120,
      align: "right",
      headerAlign: "right",
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    {
      field: "discountAmount",
      headerName: "Line discount",
      width: 120,
      align: "right",
      headerAlign: "right",
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    {
      field: "taxAmount",
      headerName: "Tax",
      width: 110,
      align: "right",
      headerAlign: "right",
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    {
      field: "lineTotal",
      headerName: "Line total",
      width: 130,
      align: "right",
      headerAlign: "right",
      renderCell: (params) => (
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {formatMoney(params.row.lineTotal)}
        </Typography>
      ),
    },
    {
      field: "status",
      headerName: "Status",
      width: 140,
      renderCell: (params) => <LineStatusChip status={params.row.status} />,
    },
    {
      field: "actions",
      headerName: "",
      type: "actions",
      width: 190,
      getActions: (params) => {
        const line = params.row;
        if (order.status === "Draft") {
          return [
            <GridActionsCellItem
              key="edit"
              label="Edit"
              icon={
                <Typography variant="caption" sx={{ fontWeight: 700, color: "primary.main" }}>
                  Edit
                </Typography>
              }
              onClick={() => onEdit(line)}
            />,
            <GridActionsCellItem
              key="remove"
              label="Remove"
              icon={
                <Typography variant="caption" sx={{ fontWeight: 700, color: "error.main" }}>
                  Remove
                </Typography>
              }
              onClick={() => onRemove(line)}
            />,
          ];
        }

        if (order.status !== "Confirmed") return [];
        if (line.status === "Delivered" || line.status === "Cancelled") return [];

        const next = nextLineStatus(line.lineType, line.status);
        const actions = [];
        if (next) {
          actions.push(
            <GridActionsCellItem
              key="advance"
              label={ADVANCE_LABEL[next] ?? next}
              icon={
                <Typography variant="caption" sx={{ fontWeight: 700, color: "primary.main" }}>
                  {ADVANCE_LABEL[next] ?? next}
                </Typography>
              }
              onClick={() => onAdvance(line, next)}
            />,
          );
        }
        actions.push(
          <GridActionsCellItem
            key="cancel"
            label="Cancel line"
            icon={
              <Typography variant="caption" sx={{ fontWeight: 700, color: "error.main" }}>
                Cancel
              </Typography>
            }
            onClick={() => onCancelLine(line)}
          />,
        );
        return actions;
      },
    },
  ];

  return (
    <SectionCard sx={{ p: 0, overflow: "hidden" }}>
      <Box sx={{ width: "100%" }}>
        <DataGrid
          rows={lines}
          columns={columns}
          density="compact"
          autoHeight
          hideFooter={lines.length <= 10}
          pageSizeOptions={[10, 25]}
          initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
          disableRowSelectionOnClick
          slots={{ noRowsOverlay: LinesEmptyOverlay }}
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
