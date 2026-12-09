"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { AppliedDiscount, OrderLine, OrderLineStatus, Payment } from "../../../db/types";
import { formatDateTime } from "../../../lib/format";
import { computeFinancials } from "../../../lib/totals";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { EmptyState } from "../../../shared/components/EmptyState";
import { PageHeader } from "../../../shared/components/PageHeader";
import { SectionCard } from "../../../shared/components/SectionCard";
import { useUiStore } from "../../../stores/uiStore";
import { useActiveValidDiscounts } from "../../discounts/hooks/useDiscounts";
import { EmployeeChips } from "../../employees/components/EmployeeChips";
import { useEmployeesByOrder } from "../../fulfillment/hooks/useFulfillment";
import { AssignEmployeesDialog } from "../../fulfillment/components/AssignEmployeesDialog";
import { PaymentDialog, RefundDialog } from "../../payments/components/PaymentDialogs";
import { useOrderDetail } from "../hooks/useOrders";
import { useOrderEvents } from "../hooks/useOrderEvents";
import { transitionLine, removeLine } from "../services/lineService";
import { cancelOrder, confirmOrder, fulfillOrder, placeOrder } from "../services/orderService";
import { removeDiscount } from "../services/orderTotalsService";
import { LINE_STATUS_LABEL } from "../types";
import { ApplyDiscountDialog } from "./ApplyDiscountDialog";
import { LineDialog } from "./LineDialog";
import { OrderDiscountsPanel } from "./OrderDiscountsPanel";
import { OrderLinesTable } from "./OrderLinesTable";
import { OrderPaymentsPanel } from "./OrderPaymentsPanel";
import { OrderSettingsDialog } from "./OrderSettingsDialog";
import { OrderStatusChip } from "./OrderChips";
import { OrderTotalsPanel } from "./OrderTotalsPanel";

const ORDERS_HREF: Route = "/modules/laundry/orders";

type LineDialogState = { line: OrderLine | null } | null;

type OrderDetailPageProps = {
  orderId: string;
};

export function OrderDetailPage({ orderId }: OrderDetailPageProps) {
  const detail = useOrderDetail(orderId);
  const discounts = useActiveValidDiscounts();
  const employeesByOrder = useEmployeesByOrder();
  const events = useOrderEvents(orderId);
  const notify = useUiStore((state) => state.notify);

  const [lineDialog, setLineDialog] = useState<LineDialogState>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [applyDiscountOpen, setApplyDiscountOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [refundTarget, setRefundTarget] = useState<{
    payment: Payment;
    refundedSoFar: number;
  } | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelLineTarget, setCancelLineTarget] = useState<OrderLine | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (detail === undefined) {
    return (
      <Box sx={{ py: 10, display: "grid", placeItems: "center" }}>
        <CircularProgress />
      </Box>
    );
  }

  if (detail === null) {
    return (
      <Stack spacing={3}>
        <PageHeader title="Order not found" subtitle="This order may have been deleted." />
        <SectionCard>
          <EmptyState
            title="Order unavailable"
            description="The order does not exist or was removed from the list."
            action={
              <Button component={Link} href={ORDERS_HREF} variant="contained" size="small">
                Back to orders
              </Button>
            }
          />
        </SectionCard>
      </Stack>
    );
  }

  const { order, customer, lines, appliedDiscounts, discounts: allDiscounts, payments, refunds } =
    detail;
  const team = employeesByOrder?.get(order.id) ?? [];
  const financials = computeFinancials(order, payments, refunds);
  const canCancel = order.status === "Draft" || order.status === "Pending" || order.status === "Confirmed";
  const pendingLines = lines.filter(
    (line) => line.status !== "Delivered" && line.status !== "Cancelled",
  );
  const canFulfill = order.status === "Confirmed" && pendingLines.length === 0 && lines.length > 0;

  const run = async (key: string, action: () => Promise<void>, message: string) => {
    if (busy !== null) return;
    setBusy(key);
    try {
      await action();
      notify(message, "success");
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : String(cause), "error");
    } finally {
      setBusy(null);
    }
  };

  const handlePlace = () =>
    run("place", () => placeOrder(order.id).then(() => undefined), `${order.orderNumber} placed.`);

  const handleConfirm = () =>
    run("confirm", () => confirmOrder(order.id).then(() => undefined), `${order.orderNumber} confirmed.`);

  const handleFulfill = () =>
    run("fulfill", () => fulfillOrder(order.id).then(() => undefined), `${order.orderNumber} fulfilled.`);

  const handleCancel = async () => {
    if (busy !== null) return;
    setBusy("cancel");
    try {
      const result = await cancelOrder(order.id);
      notify(
        result.stockPosted
          ? `${order.orderNumber} cancelled. Stock was already posted; use a manual adjustment to compensate.`
          : `${order.orderNumber} cancelled. Unused discount usage was released.`,
        result.stockPosted ? "warning" : "success",
      );
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : String(cause), "error");
    } finally {
      setBusy(null);
    }
  };

  const handleAdvance = (line: OrderLine, target: OrderLineStatus) => {
    void run(
      `line-${line.id}`,
      () => transitionLine(line.id, target),
      `${line.description} moved to ${LINE_STATUS_LABEL[target]}.`,
    );
  };

  const handleRemoveLine = (line: OrderLine) => {
    void run(
      `line-remove-${line.id}`,
      () => removeLine(line.id),
      `${line.description} removed from the draft.`,
    );
  };

  const handleCancelLine = async () => {
    if (!cancelLineTarget) return;
    const line = cancelLineTarget;
    await run(
      `line-cancel-${line.id}`,
      () => transitionLine(line.id, "Cancelled"),
      `${line.description} cancelled.`,
    );
  };

  const handleRemoveDiscount = (applied: AppliedDiscount) => {
    void run(
      `discount-${applied.id}`,
      () => removeDiscount(applied.id),
      "Discount removed.",
    );
  };

  return (
    <Stack spacing={3}>
      <PageHeader
        title={order.orderNumber}
        subtitle={`${customer?.name ?? "Archived customer"} · created ${formatDateTime(order.createdAt)}`}
        actions={
          <>
            <OrderStatusChip status={order.status} />
            <Button
              component={Link}
              href={`/modules/laundry/fulfillment?orderId=${order.id}` as Route}
              color="inherit"
            >
              Fulfillment
            </Button>
            <Button variant="outlined" onClick={() => setTeamOpen(true)}>
              Manage team
            </Button>
            <Button component={Link} href={ORDERS_HREF} color="inherit">
              Back to orders
            </Button>
          </>
        }
      />

      <SectionCard sx={{ p: 2 }}>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Typography variant="caption" color="text.secondary">
              Customer
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {customer?.name ?? "Archived customer"}
            </Typography>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Typography variant="caption" color="text.secondary">
              Confirmed
            </Typography>
            <Typography variant="body2">{formatDateTime(order.confirmedAt)}</Typography>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Typography variant="caption" color="text.secondary">
              Fulfilled
            </Typography>
            <Typography variant="body2">{formatDateTime(order.fulfilledAt)}</Typography>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Typography variant="caption" color="text.secondary">
              Cancelled
            </Typography>
            <Typography variant="body2">{formatDateTime(order.cancelledAt)}</Typography>
          </Grid>
          <Grid size={{ xs: 12 }}>
            <Typography variant="caption" color="text.secondary">
              Assigned team
            </Typography>
            <Box sx={{ mt: 0.5 }}>
              <EmployeeChips employees={team} emptyLabel="No employees assigned yet" />
            </Box>
          </Grid>
          {order.notes ? (
            <Grid size={{ xs: 12 }}>
              <Typography variant="caption" color="text.secondary">
                Notes
              </Typography>
              <Typography variant="body2">{order.notes}</Typography>
            </Grid>
          ) : null}
        </Grid>
      </SectionCard>

      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
        {order.status === "Draft" ? (
          <>
            <Button
              variant="contained"
              onClick={handlePlace}
              disabled={busy !== null}
            >
              {busy === "place" ? "Placing…" : "Place order"}
            </Button>
            <Button variant="outlined" onClick={() => setSettingsOpen(true)} disabled={busy !== null}>
              Draft settings
            </Button>
          </>
        ) : null}
        {order.status === "Pending" ? (
          <Button variant="contained" onClick={handleConfirm} disabled={busy !== null}>
            {busy === "confirm" ? "Confirming…" : "Confirm order"}
          </Button>
        ) : null}
        {order.status === "Confirmed" ? (
          <Button variant="contained" onClick={handleFulfill} disabled={busy !== null || !canFulfill}>
            {busy === "fulfill" ? "Fulfilling…" : "Fulfill order"}
          </Button>
        ) : null}
        {canCancel ? (
          <Button color="error" onClick={() => setCancelOpen(true)} disabled={busy !== null}>
            Cancel order
          </Button>
        ) : null}
      </Stack>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Stack spacing={2}>
            <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
              <Typography variant="h6" component="h2">
                Lines
              </Typography>
              {order.status === "Draft" ? (
                <Button variant="outlined" size="small" onClick={() => setLineDialog({ line: null })}>
                  Add line
                </Button>
              ) : null}
            </Stack>
            <OrderLinesTable
              order={order}
              lines={lines}
              onEdit={(line) => setLineDialog({ line })}
              onRemove={handleRemoveLine}
              onAdvance={handleAdvance}
              onCancelLine={setCancelLineTarget}
            />
          </Stack>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Stack spacing={3}>
            <OrderTotalsPanel
              order={order}
              lines={lines}
              appliedDiscounts={appliedDiscounts}
              payments={payments}
              refunds={refunds}
            />
            <OrderDiscountsPanel
              order={order}
              appliedDiscounts={appliedDiscounts}
              discounts={allDiscounts}
              lines={lines}
              onApply={() => setApplyDiscountOpen(true)}
              onRemove={handleRemoveDiscount}
            />
            <OrderPaymentsPanel
              order={order}
              payments={payments}
              refunds={refunds}
              onCollect={() => setPaymentOpen(true)}
              onRefund={(payment, refundedSoFar) => setRefundTarget({ payment, refundedSoFar })}
            />
          </Stack>
        </Grid>
      </Grid>

      <SectionCard sx={{ p: 2.5 }}>
        <Stack spacing={2}>
          <Typography variant="h6" component="h2">
            Order history
          </Typography>
          {events === undefined ? (
            <Typography variant="body2" color="text.secondary">
              Loading movements…
            </Typography>
          ) : events.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No recorded movements yet.
            </Typography>
          ) : (
            <Stack spacing={1.5}>
              {events.map((event) => (
                <Stack
                  key={event.id}
                  direction={{ xs: "column", sm: "row" }}
                  spacing={0.5}
                  sx={{ justifyContent: "space-between" }}
                >
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {event.message}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
                    {formatDateTime(event.createdAt)}
                  </Typography>
                </Stack>
              ))}
            </Stack>
          )}
        </Stack>
      </SectionCard>

      <LineDialog
        open={lineDialog !== null}
        order={order}
        line={lineDialog?.line ?? null}
        onClose={() => setLineDialog(null)}
      />
      <OrderSettingsDialog
        open={settingsOpen}
        order={order}
        onClose={() => setSettingsOpen(false)}
      />
      <ApplyDiscountDialog
        open={applyDiscountOpen}
        order={order}
        lines={lines}
        discounts={discounts ?? []}
        onClose={() => setApplyDiscountOpen(false)}
      />
      <PaymentDialog
        open={paymentOpen}
        order={order}
        outstanding={financials.outstanding}
        onClose={() => setPaymentOpen(false)}
      />
      <RefundDialog
        open={refundTarget !== null}
        payment={refundTarget?.payment ?? null}
        refundedSoFar={refundTarget?.refundedSoFar ?? 0}
        onClose={() => setRefundTarget(null)}
      />
      <ConfirmDialog
        open={cancelOpen}
        title="Cancel order"
        description="Cancelling is final. Lines that are not delivered become cancelled. If stock has already been consumed it is not restored automatically; use a manual adjustment."
        confirmLabel="Cancel order"
        onConfirm={handleCancel}
        onClose={() => setCancelOpen(false)}
      />
      <ConfirmDialog
        open={cancelLineTarget !== null}
        title="Cancel line"
        description={
          cancelLineTarget
            ? `Cancel ${cancelLineTarget.description}? If its stock was already consumed it will not be restored automatically.`
            : "This line no longer exists."
        }
        confirmLabel="Cancel line"
        onConfirm={handleCancelLine}
        onClose={() => setCancelLineTarget(null)}
      />
      <AssignEmployeesDialog
        open={teamOpen}
        orderId={order.id}
        currentEmployeeIds={team.map((employee) => employee.id)}
        onClose={() => setTeamOpen(false)}
      />
    </Stack>
  );
}
