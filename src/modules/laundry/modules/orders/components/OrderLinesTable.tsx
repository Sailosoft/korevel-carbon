"use client";

import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import CheckCircleOutlinedIcon from "@mui/icons-material/CheckCircleOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import TuneIcon from "@mui/icons-material/Tune";
import type { GridColDef } from "@mui/x-data-grid";
import type { Order, OrderLine, OrderLineStatus } from "../../../db/types";
import { formatCount } from "../../../lib/format";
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
  Claimed: "Mark claimed",
};

function LineRequirementChip({ line }: { line: OrderLine }) {
  if (line.lineType === "Service") {
    return <LineStatusChip status={line.status} />;
  }
  return (
    <StatusChip
      label={line.lineType === "Item" ? "Add-on" : "Charge"}
      tone={line.status === "Cancelled" ? "error" : "neutral"}
      variant="outlined"
    />
  );
}

function LinesEmptyState() {
  return (
    <EmptyState
      title="No lines yet"
      description="Add a service, an item add-on, or a custom line to this draft order."
    />
  );
}

const COLUMN_VISIBILITY: ResponsiveColumnVisibility = {
  sm: {
    lineType: false,
    unitPriceSnapshot: false,
    discountAmount: false,
    taxAmount: false,
  },
  md: { discountAmount: false, taxAmount: false },
};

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
      width: 80,
      valueFormatter: (value) => LINE_TYPE_LABEL[value as OrderLine["lineType"]] ?? "—",
    },
    {
      field: "description",
      headerName: "Description",
      flex: 1,
      minWidth: 160,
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
      width: 65,
      align: "right",
      headerAlign: "right",
      valueFormatter: (value) => formatCount(Number(value)),
    },
    {
      field: "unitPriceSnapshot",
      headerName: "Unit price",
      width: 90,
      align: "right",
      headerAlign: "right",
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    {
      field: "discountAmount",
      headerName: "Line discount",
      width: 95,
      align: "right",
      headerAlign: "right",
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    {
      field: "taxAmount",
      headerName: "Tax",
      width: 85,
      align: "right",
      headerAlign: "right",
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    {
      field: "lineTotal",
      headerName: "Line total",
      width: 95,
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
      width: 105,
      align: "center",
      headerAlign: "center",
      renderCell: (params) => (
        <GridCell justify="center">
          <LineRequirementChip line={params.row} />
        </GridCell>
      ),
    },
    {
      field: "actions",
      headerName: "",
      type: "actions",
      width: 120,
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
        if (line.lineType !== "Service") return [];
        if (line.status === "Claimed" || line.status === "Cancelled") return [];

        const next = nextLineStatus(line.lineType, line.status);
        const actions = [];
        if (line.status === "Received" && line.consumptionPostedAt === null) {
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
              icon: next === "Claimed" ? CheckCircleOutlinedIcon : PlayArrowIcon,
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

  const mobileActions = (line: OrderLine): MobileAction[] => {
    if (order.status === "Draft") {
      return [
        {
          key: "edit",
          label: "Edit line",
          icon: EditOutlinedIcon,
          color: "primary.main",
          onClick: () => onEdit(line),
        },
        {
          key: "remove",
          label: "Remove line",
          icon: DeleteOutlineIcon,
          color: "error.main",
          onClick: () => onRemove(line),
        },
      ];
    }

    if (order.status !== "Confirmed") return [];
    if (line.lineType !== "Service") return [];
    if (line.status === "Claimed" || line.status === "Cancelled") return [];

    const next = nextLineStatus(line.lineType, line.status);
    const actions: MobileAction[] = [];
    if (line.status === "Received" && line.consumptionPostedAt === null) {
      actions.push({
        key: "recipe",
        label: "Edit consumed items",
        icon: TuneIcon,
        color: "warning.main",
        onClick: () => onEdit(line),
      });
    }
    if (next) {
      actions.push({
        key: "advance",
        label: ADVANCE_LABEL[next] ?? next,
        icon: next === "Claimed" ? CheckCircleOutlinedIcon : PlayArrowIcon,
        color: "primary.main",
        onClick: () => onAdvance(line, next),
      });
    }
    actions.push({
      key: "cancel",
      label: "Cancel line",
      icon: CancelOutlinedIcon,
      color: "error.main",
      onClick: () => onCancelLine(line),
    });
    return actions;
  };

  return (
    <ResponsiveDataTable
      rows={lines}
      columns={columns}
      getRowId={(row) => row.id}
      autoHeight
      hideFooter={lines.length <= 10}
      pageSizeOptions={[10, 25]}
      emptyState={<LinesEmptyState />}
      columnVisibility={COLUMN_VISIBILITY}
      renderMobileCard={(line) => (
        <MobileRecordCard
          primary={line.description}
          secondary={`${LINE_TYPE_LABEL[line.lineType]} · qty ${formatCount(line.count)}`}
          status={<LineRequirementChip line={line} />}
          actions={mobileActions(line)}
          meta={
            <Stack spacing={0.5}>
              <MobileField label="Unit price" value={formatMoney(line.unitPriceSnapshot)} />
              <MobileField label="Line total" value={formatMoney(line.lineTotal)} strong />
              {line.consumptionPostedAt ? (
                <MobileField
                  label="Stock posted"
                  value={new Date(line.consumptionPostedAt).toLocaleDateString("en-GB")}
                  tone="muted"
                />
              ) : null}
            </Stack>
          }
        />
      )}
    />
  );
}
