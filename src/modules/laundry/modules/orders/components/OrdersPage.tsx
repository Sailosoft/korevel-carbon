"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { DATE_PRESET_LABEL } from "../../../lib/dateRange";
import { ActiveFilterChips } from "../../../shared/components/ActiveFilterChips";
import { PageHeader } from "../../../shared/components/PageHeader";
import { useCustomers } from "../../customers/hooks/useCustomers";
import { useEmployees } from "../../employees/hooks/useEmployees";
import { TagManagerDialog } from "../../tags/components/TagManagerDialog";
import { useTags } from "../../tags/hooks/useTags";
import { useOrderListRows } from "../hooks/useOrders";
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
    </Stack>
  );
}
