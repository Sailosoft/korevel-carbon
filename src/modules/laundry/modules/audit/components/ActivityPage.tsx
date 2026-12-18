"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import type { Route } from "next";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { laundryDb } from "../../../db/database";
import { formatDateTime } from "../../../lib/format";
import { PageHeader } from "../../../shared/components/PageHeader";
import { RequirePermission } from "../../../shared/components/RequirePermission";
import { SectionCard } from "../../../shared/components/SectionCard";

export function ActivityPage() {
  const [tab, setTab] = useState<"all" | "tasks" | "orders">("all");
  const [search, setSearch] = useState("");
  const [actorFilter, setActorFilter] = useState("");

  const data = useLiveQuery(async () => {
    const [activity, events, orders] = await Promise.all([
      laundryDb.activityLog.toArray(),
      laundryDb.orderEvents.toArray(),
      laundryDb.orders.toArray(),
    ]);
    return {
      activity: activity.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      events: events.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      ordersById: new Map(orders.map((order) => [order.id, order])),
    };
  }, []);

  const actors = useMemo(() => {
    const set = new Set<string>();
    for (const row of data?.activity ?? []) set.add(row.actorName);
    for (const row of data?.events ?? []) set.add(row.actorName ?? "System (pre-upgrade)");
    return Array.from(set).sort();
  }, [data]);

  const needle = search.trim().toLowerCase();
  const activityRows = (data?.activity ?? []).filter((row) => {
    if (actorFilter && row.actorName !== actorFilter) return false;
    if (needle === "") return true;
    return [row.summary, row.action, row.module, row.entityType, row.actorName, row.metadata ?? ""]
      .join(" ")
      .toLowerCase()
      .includes(needle);
  });
  const taskRows = (data?.events ?? []).filter((row) => {
    if (actorFilter && (row.actorName ?? "System (pre-upgrade)") !== actorFilter) return false;
    if (
      tab === "tasks" &&
      !["LineStatusChanged", "LineEmployeesAssigned", "LineAdded", "LineUpdated", "LineRemoved"].includes(row.type)
    ) {
      return false;
    }
    if (needle === "") return true;
    return [row.message, row.type, row.actorName ?? "", row.orderLineId ?? ""].join(" ").toLowerCase().includes(needle);
  });

  return (
    <RequirePermission permission="audit.view">
      <Stack spacing={{ xs: 2, sm: 3 }}>
        <PageHeader
          title="Activity Log"
          subtitle="Per-user audit trail across modules, plus task queue history for line movements and assignments."
        />
        <Tabs value={tab} onChange={(_e, value) => setTab(value)}>
          <Tab value="all" label={`All activity (${data?.activity.length ?? 0})`} />
          <Tab value="tasks" label="Task queue history" />
          <Tab value="orders" label={`Order events (${data?.events.length ?? 0})`} />
        </Tabs>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
          <TextField
            size="small"
            label="Search log"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ flex: 1 }}
          />
          <TextField
            size="small"
            select
            label="Actor"
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            slotProps={{ select: { native: true } }}
            sx={{ minWidth: 200 }}
          >
            <option value="">All actors</option>
            {actors.map((actor) => (
              <option key={actor} value={actor}>{actor}</option>
            ))}
          </TextField>
        </Stack>
        {tab === "all" ? (
          <SectionCard sx={{ p: 0, overflow: "hidden" }}>
            <TableContainer sx={{ maxHeight: 600 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>When</TableCell>
                    <TableCell>Actor</TableCell>
                    <TableCell>Module</TableCell>
                    <TableCell>Action</TableCell>
                    <TableCell>Summary</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {activityRows.slice(0, 400).map((row) => (
                    <TableRow key={row.id}>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDateTime(row.createdAt)}</TableCell>
                      <TableCell>{row.actorName}</TableCell>
                      <TableCell>{row.module}</TableCell>
                      <TableCell>{row.action}</TableCell>
                      <TableCell>{row.summary}</TableCell>
                    </TableRow>
                  ))}
                  {activityRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5}>
                        <Typography variant="body2" color="text.secondary">No activity matches these filters.</Typography>
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </TableContainer>
          </SectionCard>
        ) : (
          <SectionCard sx={{ p: 0, overflow: "hidden" }}>
            <TableContainer sx={{ maxHeight: 600 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>When</TableCell>
                    <TableCell>Actor</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell>Order</TableCell>
                    <TableCell>Message</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {taskRows.slice(0, 400).map((row) => {
                    const order = data?.ordersById.get(row.orderId);
                    return (
                      <TableRow key={row.id}>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDateTime(row.createdAt)}</TableCell>
                        <TableCell>{row.actorName ?? "System (pre-upgrade)"}</TableCell>
                        <TableCell>{row.type}</TableCell>
                        <TableCell>
                          <Link href={`/modules/laundry/orders/${row.orderId}` as Route}>
                            {order?.orderNumber ?? row.orderId}
                          </Link>
                        </TableCell>
                        <TableCell>{row.message}</TableCell>
                      </TableRow>
                    );
                  })}
                  {taskRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5}>
                        <Typography variant="body2" color="text.secondary">No order events match these filters.</Typography>
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </TableContainer>
          </SectionCard>
        )}
      </Stack>
    </RequirePermission>
  );
}
