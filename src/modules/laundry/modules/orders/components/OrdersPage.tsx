"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { downloadCsv, moneyValue } from "../../../lib/csv";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { DATE_PRESET_LABEL } from "../../../lib/dateRange";
import { ActiveFilterChips } from "../../../shared/components/ActiveFilterChips";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { PageHeader } from "../../../shared/components/PageHeader";
import { useUiStore } from "../../../stores/uiStore";
import { usePermission } from "../../auth/hooks/useAuth";
import { useCustomers } from "../../customers/hooks/useCustomers";
import { useEmployees } from "../../employees/hooks/useEmployees";
import { TagManagerDialog } from "../../tags/components/TagManagerDialog";
import { useTags } from "../../tags/hooks/useTags";
import { useOrderListRows } from "../hooks/useOrders";
import { cancelOrder, deleteOrder } from "../services/orderService";
import { filterOrderListRows } from "../services/orderFilters";
import {
  createDefaultOrderFilters,
  ORDER_STATUS_LABEL,
  type OrderFilters,
  type OrderListRow,
} from "../types";
import { DeleteOrderDialog } from "./DeleteOrderDialog";
import { NewOrderDialog } from "./NewOrderDialog";
import { OrderFilterDialog } from "./OrderFilterDialog";
import { OrderHistoryDialog } from "./OrderHistoryDialog";
import { OrdersTable } from "./OrdersTable";
import { OrdersToolbar } from "./OrdersToolbar";

const PAYMENT_LABEL: Record<OrderFilters["paymentState"], string> = {
  any: "Any payment state",
  outstanding: "Outstanding balance",
  paid: "Paid in full",
};

export function OrdersPage() {
  const router = useRouter();
  const rows = useOrderListRows();
  const customers = useCustomers();
  const employees = useEmployees();
  const tags = useTags();
  const [filters, setFilters] = useState<OrderFilters>(createDefaultOrderFilters);
  const debouncedSearch = useDebouncedValue(filters.search, 200);
  const [filterOpen, setFilterOpen] = useState(false);
  const [tagManagerOpen, setTagManagerOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCancelOpen, setBulkCancelOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const notify = useUiStore((state) => state.notify);
  const canCancel = usePermission("orders.cancel");
  const canManage = usePermission("orders.manage");

  const [newOpen, setNewOpen] = useState(false);
  const [deleting, setDeleting] = useState<OrderListRow | null>(null);
  const [historyRow, setHistoryRow] = useState<OrderListRow | null>(null);

  const filtered = useMemo(
    () =>
      filterOrderListRows(rows ?? [], {
        ...filters,
        search: debouncedSearch,
      }),
    [rows, filters, debouncedSearch],
  );

  const activeFilterCount =
    filters.statuses.length +
    (filters.customerId ? 1 : 0) +
    filters.employeeIds.length +
    filters.tagIds.length +
    (filters.date.preset !== "all" ? 1 : 0) +
    (filters.paymentState !== "any" ? 1 : 0);

  const statusLabel = (status: OrderFilters["statuses"][number]) =>
    ORDER_STATUS_LABEL[status];

  const chips = [
    ...filters.statuses.map((status) => ({
      key: `status-${status}`,
      label: `Status: ${statusLabel(status)}`,
      onRemove: () =>
        setFilters({
          ...filters,
          statuses: filters.statuses.filter((value) => value !== status),
        }),
    })),
    ...(filters.customerId
      ? [
          {
            key: "customer",
            label: `Customer: ${
              (customers ?? []).find((customer) => customer.id === filters.customerId)?.name ??
              "Selected"
            }`,
            onRemove: () => setFilters({ ...filters, customerId: null }),
          },
        ]
      : []),
    ...filters.employeeIds.map((employeeId) => ({
      key: `employee-${employeeId}`,
      label: `Employee: ${
        (employees ?? []).find((employee) => employee.id === employeeId)?.name ?? "Selected"
      }`,
      onRemove: () =>
        setFilters({
          ...filters,
          employeeIds: filters.employeeIds.filter((id) => id !== employeeId),
        }),
    })),
    ...filters.tagIds.map((tagId) => ({
      key: `tag-${tagId}`,
      label: `Tag: ${(tags ?? []).find((tag) => tag.id === tagId)?.name ?? "Selected"}`,
      onRemove: () =>
        setFilters({
          ...filters,
          tagIds: filters.tagIds.filter((id) => id !== tagId),
        }),
    })),
    ...(filters.date.preset !== "all"
      ? [
          {
            key: "date",
            label: `Date: ${
              filters.date.preset === "custom"
                ? `${filters.date.from ?? "…"} to ${filters.date.to ?? "…"}`
                : DATE_PRESET_LABEL[filters.date.preset]
            }`,
            onRemove: () =>
              setFilters({
                ...filters,
                date: { preset: "all", from: null, to: null },
              }),
          },
        ]
      : []),
    ...(filters.paymentState !== "any"
      ? [
          {
            key: "payment",
            label: `Payment: ${PAYMENT_LABEL[filters.paymentState]}`,
            onRemove: () => setFilters({ ...filters, paymentState: "any" }),
          },
        ]
      : []),
  ];

  const handleOpen = (row: OrderListRow) => {
    router.push(`/modules/laundry/orders/${row.order.id}` as Route);
  };

  return (
    <Stack spacing={{ xs: 2, sm: 3 }}>
      <PageHeader
        title="Orders"
        subtitle="Laundry jobs from draft through fulfilment, with snapshotted prices and derived totals."
      />
      <OrdersToolbar
        filters={filters}
        activeFilterCount={activeFilterCount}
        onSearchChange={(search) => setFilters({ ...filters, search })}
        onOpenFilters={() => setFilterOpen(true)}
        onManageTags={() => setTagManagerOpen(true)}
        onNewOrder={() => setNewOpen(true)}
      />
      <ActiveFilterChips
        chips={chips}
        onClearAll={() =>
          setFilters({ ...createDefaultOrderFilters(), search: filters.search })
        }
      />
      <OrdersTable
        rows={filtered}
        loading={rows === undefined}
        onOpen={handleOpen}
        onHistory={setHistoryRow}
        onDelete={setDeleting}
        selectable
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
        bulkActions={(ids, clear) => (
          <>
            <Button
              size="small"
              variant="outlined"
              onClick={() => {
                const selectedRows = filtered.filter((row) => ids.includes(row.order.id));
                downloadCsv(
                  "orders-selected",
                  ["Order", "Customer", "Status", "Total (PHP)", "Paid (PHP)", "Outstanding (PHP)", "Created"],
                  selectedRows.map((row) => [
                    row.order.orderNumber,
                    row.customerName,
                    row.order.status,
                    moneyValue(row.order.total),
                    moneyValue(row.paidTotal),
                    moneyValue(row.outstanding),
                    row.order.createdAt,
                  ]),
                );
                notify(`${selectedRows.length} order(s) exported.`, "success");
              }}
            >
              Export CSV
            </Button>
            {canCancel ? (
              <Button size="small" color="warning" variant="outlined" onClick={() => setBulkCancelOpen(true)} disabled={ids.length === 0}>
                Cancel selected
              </Button>
            ) : null}
            {canManage ? (
              <Button size="small" color="error" variant="outlined" onClick={() => setBulkDeleteOpen(true)} disabled={ids.length === 0}>
                Delete selected
              </Button>
            ) : null}
            <Button size="small" onClick={clear}>Clear selection</Button>
          </>
        )}
      />
      <Typography variant="body2" color="text.secondary">
        {filtered.length} of {rows?.length ?? 0} orders shown
      </Typography>
      <OrderFilterDialog
        open={filterOpen}
        filters={filters}
        onApply={setFilters}
        onClose={() => setFilterOpen(false)}
      />
      <TagManagerDialog open={tagManagerOpen} onClose={() => setTagManagerOpen(false)} />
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
      <ConfirmDialog
        open={bulkCancelOpen}
        onClose={() => setBulkCancelOpen(false)}
        title="Cancel selected orders"
        description={`Cancel ${selectedIds.length} selected order(s)? Eligible Draft, Pending and Confirmed orders will reverse posted stock and release discounts.`}
        confirmLabel="Cancel eligible orders"
        onConfirm={async () => {
          let succeeded = 0;
          const skipped: string[] = [];
          for (const id of selectedIds) {
            try {
              await cancelOrder(id);
              succeeded += 1;
            } catch (cause) {
              const row = rows?.find((candidate) => candidate.order.id === id);
              skipped.push(`${row?.order.orderNumber ?? id} (${cause instanceof Error ? cause.message : "failed"})`);
            }
          }
          notify(`${succeeded} cancelled${skipped.length > 0 ? `; ${skipped.length} skipped: ${skipped.slice(0, 2).join("; ")}` : ""}.`, skipped.length > 0 ? "warning" : "success");
          setSelectedIds([]);
        }}
      />
      <ConfirmDialog
        open={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        title="Delete selected orders"
        description={`Move ${selectedIds.length} selected order(s) to Trash? Only Draft or Cancelled orders can be deleted.`}
        confirmLabel="Delete eligible orders"
        onConfirm={async () => {
          let succeeded = 0;
          let skipped = 0;
          for (const id of selectedIds) {
            try {
              await deleteOrder(id);
              succeeded += 1;
            } catch {
              skipped += 1;
            }
          }
          notify(`${succeeded} deleted${skipped > 0 ? `; ${skipped} skipped (not Draft/Cancelled)` : ""}.`, skipped > 0 ? "warning" : "success");
          setSelectedIds([]);
        }}
      />
    </Stack>
  );
}
