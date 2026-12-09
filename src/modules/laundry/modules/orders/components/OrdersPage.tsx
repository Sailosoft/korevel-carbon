"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { OrderStatus } from "../../../db/types";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { PageHeader } from "../../../shared/components/PageHeader";
import { useOrderListRows } from "../hooks/useOrders";
import type { OrderListRow } from "../types";
import { DeleteOrderDialog } from "./DeleteOrderDialog";
import { NewOrderDialog } from "./NewOrderDialog";
import { OrderHistoryDialog } from "./OrderHistoryDialog";
import { OrdersTable } from "./OrdersTable";
import { OrdersToolbar } from "./OrdersToolbar";

export function OrdersPage() {
  const router = useRouter();
  const rows = useOrderListRows();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<OrderStatus | null>(null);
  const debouncedSearch = useDebouncedValue(search, 200);

  const [newOpen, setNewOpen] = useState(false);
  const [deleting, setDeleting] = useState<OrderListRow | null>(null);
  const [historyRow, setHistoryRow] = useState<OrderListRow | null>(null);

  const filtered = useMemo(() => {
    const needle = debouncedSearch.trim().toLowerCase();
    return (rows ?? []).filter((row) => {
      if (status !== null && row.order.status !== status) return false;
      if (needle === "") return true;
      return [row.order.orderNumber, row.customerName].some((value) =>
        value.toLowerCase().includes(needle),
      );
    });
  }, [rows, status, debouncedSearch]);

  const handleOpen = (row: OrderListRow) => {
    router.push(`/modules/laundry/orders/${row.order.id}` as Route);
  };

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Orders"
        subtitle="Laundry jobs from draft through fulfilment, with snapshotted prices and derived totals."
      />
      <OrdersToolbar
        search={search}
        status={status}
        onSearchChange={setSearch}
        onStatusChange={setStatus}
        onNewOrder={() => setNewOpen(true)}
      />
      <OrdersTable
        rows={filtered}
        loading={rows === undefined}
        onOpen={handleOpen}
        onHistory={setHistoryRow}
        onDelete={setDeleting}
      />
      <Typography variant="body2" color="text.secondary">
        {filtered.length} of {rows?.length ?? 0} orders shown
      </Typography>
      <NewOrderDialog open={newOpen} onClose={() => setNewOpen(false)} />
      <DeleteOrderDialog
        open={deleting !== null}
        row={deleting}
        onClose={() => setDeleting(null)}
      />
      <OrderHistoryDialog
        open={historyRow !== null}
        orderId={historyRow?.order.id ?? null}
        orderNumber={historyRow?.order.orderNumber ?? ""}
        onClose={() => setHistoryRow(null)}
      />
    </Stack>
  );
}
