"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Route } from "next";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { DATE_PRESET_LABEL } from "../../../lib/dateRange";
import { ActiveFilterChips } from "../../../shared/components/ActiveFilterChips";
import { PageHeader } from "../../../shared/components/PageHeader";
import { useCustomers } from "../../customers/hooks/useCustomers";
import { useEmployees } from "../../employees/hooks/useEmployees";
import { LINE_STATUS_LABEL } from "../../orders/types";
import { useTags } from "../../tags/hooks/useTags";
import { useFulfillmentRows } from "../hooks/useFulfillment";
import { filterFulfillmentRows } from "../services/fulfillmentFilters";
import {
  createDefaultFulfillmentFilters,
  type FulfillmentFilters,
  type FulfillmentRow,
} from "../types";
import { useUiStore } from "../../../stores/uiStore";
import { AssignLineEmployeesDialog } from "./AssignLineEmployeesDialog";
import { FulfillmentBoard } from "./FulfillmentBoard";
import { FulfillmentFilterDialog } from "./FulfillmentFilterDialog";
import { FulfillmentTable } from "./FulfillmentTable";
import { FulfillmentToolbar } from "./FulfillmentToolbar";
import { LineStatusDialog } from "./LineStatusDialog";
import type { OrderLine } from "../../../db/types";

export function FulfillmentPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orderFilter = searchParams.get("orderId");
  const rows = useFulfillmentRows();
  const customers = useCustomers();
  const employees = useEmployees();
  const tags = useTags();
  const viewMode = useUiStore((state) => state.fulfillmentViewMode);
  const setViewMode = useUiStore((state) => state.setFulfillmentViewMode);
  const [filters, setFilters] = useState<FulfillmentFilters>(createDefaultFulfillmentFilters);
  const debouncedSearch = useDebouncedValue(filters.search, 200);
  const [filterOpen, setFilterOpen] = useState(false);
  const [statusLine, setStatusLine] = useState<OrderLine | null>(null);
  const [assignTarget, setAssignTarget] = useState<FulfillmentRow | null>(null);

  const filtered = useMemo(() => {
    const visible = filterFulfillmentRows(rows ?? [], {
      ...filters,
      search: debouncedSearch,
    });
    if (orderFilter === null) return visible;
    return visible.filter((row) => row.order.id === orderFilter);
  }, [rows, filters, debouncedSearch, orderFilter]);

  const activeFilterCount =
    filters.statuses.length +
    (filters.customerId ? 1 : 0) +
    filters.employeeIds.length +
    filters.tagIds.length +
    (filters.date.preset !== "all" ? 1 : 0) +
    (filters.unassignedOnly ? 1 : 0) +
    (filters.overdueOnly ? 1 : 0);

  const chips = [
    ...filters.statuses.map((status) => ({
      key: `status-${status}`,
      label: `Status: ${LINE_STATUS_LABEL[status]}`,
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
    ...(filters.unassignedOnly
      ? [
          {
            key: "unassigned",
            label: "Unassigned only",
            onRemove: () => setFilters({ ...filters, unassignedOnly: false }),
          },
        ]
      : []),
    ...(filters.overdueOnly
      ? [
          {
            key: "overdue",
            label: "Overdue only",
            onRemove: () => setFilters({ ...filters, overdueOnly: false }),
          },
        ]
      : []),
  ];

  const handleOpenOrder = (row: FulfillmentRow) => {
    router.push(`/modules/laundry/orders/${row.order.id}` as Route);
  };

  return (
    <Stack spacing={{ xs: 2, sm: 3 }}>
      <PageHeader
        title="Fulfillment"
        subtitle="Kanban queue, line-level assignments, timers and ETAs for confirmed service work."
      />
      <FulfillmentToolbar
        filters={filters}
        activeFilterCount={activeFilterCount}
        viewMode={viewMode}
        onSearchChange={(search) => setFilters({ ...filters, search })}
        onOpenFilters={() => setFilterOpen(true)}
        onViewModeChange={setViewMode}
      />
      <ActiveFilterChips
        chips={chips}
        onClearAll={() =>
          setFilters({ ...createDefaultFulfillmentFilters(), search: filters.search })
        }
      />
      {viewMode === "board" ? (
        <FulfillmentBoard
          rows={filtered}
          onAssign={setAssignTarget}
          onOpenOrder={handleOpenOrder}
        />
      ) : (
        <FulfillmentTable
          rows={filtered}
          loading={rows === undefined}
          onSetStatus={(row) => setStatusLine(row.line)}
          onAssign={setAssignTarget}
          onOpenOrder={handleOpenOrder}
        />
      )}
      <Typography variant="body2" color="text.secondary">
        {filtered.length} of {rows?.length ?? 0} service line(s) shown
        {orderFilter !== null ? " · filtered to one order" : ""}
      </Typography>
      <FulfillmentFilterDialog
        open={filterOpen}
        filters={filters}
        onApply={setFilters}
        onClose={() => setFilterOpen(false)}
      />
      <LineStatusDialog
        open={statusLine !== null}
        line={statusLine}
        onClose={() => setStatusLine(null)}
      />
      <AssignLineEmployeesDialog
        open={assignTarget !== null}
        lineId={assignTarget?.line.id ?? null}
        lineLabel={assignTarget?.line.description}
        currentEmployeeIds={(assignTarget?.employees ?? []).map((employee) => employee.id)}
        onClose={() => setAssignTarget(null)}
      />
    </Stack>
  );
}
