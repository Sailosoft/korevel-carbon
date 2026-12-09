"use client";

import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import CheckCircleOutlinedIcon from "@mui/icons-material/CheckCircleOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import TuneIcon from "@mui/icons-material/Tune";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import type { Order, OrderLine, OrderLineStatus } from "../../../db/types";
import { formatCount } from "../../../lib/format";
import { formatMoney } from "../../../lib/money";
import { ClickableCell } from "../../../shared/components/ClickableCell";
import { EmptyState } from "../../../shared/components/EmptyState";
import { GridCell } from "../../../shared/components/GridCell";
import { buildGridAction } from "../../../shared/components/gridActions";
import { SectionCard } from "../../../shared/components/SectionCard";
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
      renderCell: (params) =>
        order.status === "Draft" ? (
          <Stack spacing={0} sx={{ justifyContent: "center", height: "100%", minWidth: 0 }}>
            <ClickableCell onClick={() => onEdit(params.row)} title="Edit line">
              {params.row.description}
            </ClickableCell>
            {params.row.consumptionPostedAt ? (
              <Typography variant="caption" color="text.secondary">
                Stock posted {new Date(params.row.consumptionPostedAt).toLocaleDateString("en-GB")}
              </Typography>
            ) : null}
          </Stack>
        ) : (
          <Stack spacing={0} sx={{ justifyContent: "center", height: "100%", minWidth: 0 }}>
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
      width: 150,
      align: "center",
      headerAlign: "center",
      renderCell: (params) => (
        <GridCell justify="center">
          <LineStatusChip status={params.row.status} />
        </GridCell>
      ),
    },
    {
      field: "actions",
      headerName: "",
      type: "actions",
      width: 140,
      align: "center",
      headerAlign: "center",
      getActions: (params) => {
        const line = params.row;
        if (order.status === "Draft") {
          return [
            buildGridAction({
              key: "edit",
              label: "Edit",
              icon: EditOutlinedIcon,
              color: "primary.main",
              onClick: () => onEdit(line),
            }),
            buildGridAction({
              key: "remove",
              label: "Remove",
              icon: DeleteOutlineIcon,
              color: "error.main",
              onClick: () => onRemove(line),
            }),
          ];
        }

        if (order.status !== "Confirmed") return [];
        if (line.status === "Delivered" || line.status === "Cancelled") return [];

        const next = nextLineStatus(line.lineType, line.status);
        const actions = [];
        if (
          line.lineType === "Service" &&
          line.status === "Received" &&
          line.consumptionPostedAt === null
        ) {
          actions.push(
            buildGridAction({
              key: "recipe",
              label: "Edit consumed items",
              icon: TuneIcon,
              color: "warning.main",
              onClick: () => onEdit(line),
            }),
          );
        }
        if (next) {
          actions.push(
            buildGridAction({
              key: "advance",
              label: ADVANCE_LABEL[next] ?? next,
              icon: next === "Delivered" ? CheckCircleOutlinedIcon : PlayArrowIcon,
              color: "primary.main",
              onClick: () => onAdvance(line, next),
            }),
          );
        }
        actions.push(
          buildGridAction({
            key: "cancel",
            label: "Cancel line",
            icon: CancelOutlinedIcon,
            color: "error.main",
            onClick: () => onCancelLine(line),
          }),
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
