"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Route } from "next";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { PageHeader } from "../../../shared/components/PageHeader";
import { useEmployees } from "../../employees/hooks/useEmployees";
import type { OrderLine } from "../../../db/types";
import { useFulfillmentRows } from "../hooks/useFulfillment";
import type { FulfillmentFilters, FulfillmentRow } from "../types";
import { AssignEmployeesDialog } from "./AssignEmployeesDialog";
import { FulfillmentTable } from "./FulfillmentTable";
import { FulfillmentToolbar } from "./FulfillmentToolbar";
import { LineStatusDialog } from "./LineStatusDialog";

export function FulfillmentPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orderFilter = searchParams.get("orderId");
  const rows = useFulfillmentRows();
  const employees = useEmployees();
  const [filters, setFilters] = useState<FulfillmentFilters>({
    search: "",
    employeeId: null,
    status: null,
  });
  const debouncedSearch = useDebouncedValue(filters.search, 200);
  const [statusLine, setStatusLine] = useState<OrderLine | null>(null);
  const [assignTarget, setAssignTarget] = useState<FulfillmentRow | null>(null);

  const filtered = useMemo(() => {
    const needle = debouncedSearch.trim().toLowerCase();
    return (rows ?? []).filter((row) => {
      if (orderFilter !== null && row.order.id !== orderFilter) return false;
      if (filters.status !== null && row.line.status !== filters.status) return false;
      if (
        filters.employeeId !== null &&
        !row.employees.some((employee) => employee.id === filters.employeeId)
      ) {
        return false;
      }
      if (needle === "") return true;
      return [row.order.orderNumber, row.customerName, row.line.description].some((value) =>
        value.toLowerCase().includes(needle),
      );
    });
  }, [rows, filters.status, filters.employeeId, debouncedSearch, orderFilter]);

  const handleOpenOrder = (row: FulfillmentRow) => {
    router.push(`/modules/laundry/orders/${row.order.id}` as Route);
  };

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Fulfillment"
        subtitle="Work through confirmed order lines, see the assigned team, and move each task to its next status."
      />
      <FulfillmentToolbar
        filters={filters}
        employees={employees ?? []}
        onFiltersChange={setFilters}
      />
      <FulfillmentTable
        rows={filtered}
        loading={rows === undefined || employees === undefined}
        onSetStatus={(row) => setStatusLine(row.line)}
        onAssign={setAssignTarget}
        onOpenOrder={handleOpenOrder}
      />
      <Typography variant="body2" color="text.secondary">
        {filtered.length} of {rows?.length ?? 0} task line(s) shown
        {orderFilter !== null ? " · filtered to one order" : ""}
      </Typography>
      <LineStatusDialog
        open={statusLine !== null}
        line={statusLine}
        onClose={() => setStatusLine(null)}
      />
      <AssignEmployeesDialog
        open={assignTarget !== null}
        orderId={assignTarget?.order.id ?? null}
        currentEmployeeIds={(assignTarget?.employees ?? []).map((employee) => employee.id)}
        onClose={() => setAssignTarget(null)}
      />
    </Stack>
  );
}
