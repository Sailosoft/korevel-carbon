"use client";

import Link from "next/link";
import type { Route } from "next";
import GroupAddOutlinedIcon from "@mui/icons-material/GroupAddOutlined";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import type { OrderLineStatus } from "../../../db/types";
import { formatDuration, isLineOverdue, timeRemainingLabel } from "../../../lib/eta";
import { useNow } from "../../../hooks/useNow";
import { useUiStore } from "../../../stores/uiStore";
import { EmployeeChips } from "../../employees/components/EmployeeChips";
import { transitionLine } from "../../orders/services/lineService";
import { LINE_STATUS_LABEL } from "../../orders/types";
import type { FulfillmentRow } from "../types";

const COLUMNS: OrderLineStatus[] = ["Received", "InProgress", "Ready"];

const NEXT_STATUS: Partial<Record<OrderLineStatus, OrderLineStatus>> = {
  Received: "InProgress",
  InProgress: "Ready",
  Ready: "Claimed",
};

function nextLabel(status: OrderLineStatus): string {
  if (status === "Received") return "Start";
  if (status === "InProgress") return "Mark ready";
  return "Claim";
}

type FulfillmentBoardProps = {
  rows: FulfillmentRow[];
  onAssign: (row: FulfillmentRow) => void;
  onOpenOrder: (row: FulfillmentRow) => void;
};

export function FulfillmentBoard({ rows, onAssign, onOpenOrder }: FulfillmentBoardProps) {
  const now = useNow(30_000);
  const notify = useUiStore((state) => state.notify);

  const advance = async (row: FulfillmentRow) => {
    const target = NEXT_STATUS[row.line.status];
    if (!target) return;
    try {
      await transitionLine(row.line.id, target);
      notify(`${row.line.description} → ${LINE_STATUS_LABEL[target]}.`, "success");
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : String(cause), "error");
    }
  };

  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "repeat(3, minmax(270px, 1fr))", lg: "repeat(3, minmax(0, 1fr))" },
        gap: 2,
        overflowX: { xs: "auto", lg: "visible" },
        pb: 1,
      }}
    >
      {COLUMNS.map((status) => {
        const items = rows.filter((row) => row.line.status === status);
        return (
          <Box key={status} sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1.5 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                {LINE_STATUS_LABEL[status]}
              </Typography>
              <Chip size="small" label={items.length} />
            </Stack>
            <Stack spacing={1.5}>
              {items.length === 0 ? (
                <Paper variant="outlined" sx={{ p: 2, textAlign: "center", color: "text.secondary" }}>
                  <Typography variant="body2">No lines</Typography>
                </Paper>
              ) : null}
              {items.map((row) => {
                const overdue = isLineOverdue(row.line, now);
                const remaining = timeRemainingLabel(row.line.dueAt, now);
                const elapsed = row.line.startedAt
                  ? formatDuration(now.getTime() - new Date(row.line.startedAt).getTime())
                  : null;
                return (
                  <Paper
                    key={row.line.id}
                    variant="outlined"
                    sx={{
                      p: 1.75,
                      borderColor: overdue ? "error.main" : "divider",
                      borderLeftWidth: 4,
                      borderLeftColor: overdue
                        ? "error.main"
                        : status === "Ready"
                          ? "success.main"
                          : status === "InProgress"
                            ? "warning.main"
                            : "primary.main",
                      bgcolor: overdue ? "rgba(211,47,47,0.03)" : "background.paper",
                    }}
                  >
                    <Stack spacing={1}>
                      <Stack direction="row" spacing={1} sx={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography
                            component={Link}
                            href={`/modules/laundry/orders/${row.order.id}` as Route}
                            variant="caption"
                            color="primary.main"
                            sx={{ fontWeight: 700, textDecoration: "none" }}
                          >
                            {row.order.orderNumber}
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                            {row.line.description}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {row.customerName} · qty {row.line.count}
                          </Typography>
                        </Box>
                        {overdue ? <Chip size="small" color="error" label="Overdue" /> : null}
                      </Stack>
                      <Stack direction="row" spacing={0.75} sx={{ flexWrap: "wrap", rowGap: 0.5 }}>
                        {remaining ? (
                          <Chip size="small" variant="outlined" color={overdue ? "error" : "default"} label={remaining} />
                        ) : (
                          <Chip size="small" variant="outlined" label="No ETA" />
                        )}
                        {elapsed ? <Chip size="small" variant="outlined" label={`Elapsed ${elapsed}`} /> : null}
                        {row.garmentTotal > 0 ? (
                          <Chip
                            size="small"
                            variant="outlined"
                            label={`Garments ${row.garmentReady}/${row.garmentTotal} ready`}
                          />
                        ) : null}
                      </Stack>
                      <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 0.5 }}>
                        <EmployeeChips employees={row.employees} max={3} />
                      </Stack>
                      <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", justifyContent: "space-between" }}>
                        <Button size="small" variant="contained" onClick={() => void advance(row)}>
                          {nextLabel(row.line.status)}
                        </Button>
                        <Stack direction="row" spacing={0.25}>
                          <Tooltip title="Assign line employees">
                            <IconButton size="small" onClick={() => onAssign(row)} aria-label="Assign line employees">
                              <GroupAddOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Button size="small" color="inherit" onClick={() => onOpenOrder(row)}>
                            Order
                          </Button>
                        </Stack>
                      </Stack>
                    </Stack>
                  </Paper>
                );
              })}
            </Stack>
          </Box>
        );
      })}
    </Box>
  );
}
