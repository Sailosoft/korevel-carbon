"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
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
import { PaymentDialog, ReasonDialog, RefundDialog } from "../../payments/components/PaymentDialogs";
import { OrderTagsDialog } from "../../tags/components/OrderTagsDialog";
import { TagChips } from "../../tags/components/TagChips";
import { useOrderTags } from "../../tags/hooks/useTags";
import { useOrderDetail } from "../hooks/useOrders";
import { useOrderEvents } from "../hooks/useOrderEvents";
import { transitionLine, removeLine } from "../services/lineService";
import {
  cancelOrder,
  confirmOrder,
  duplicateOrder,
  fulfillOrder,
  placeOrder,
  reopenOrder,
  restoreStockForCancelledOrder,
} from "../services/orderService";
import { removeDiscount, syncAutomaticDiscounts } from "../services/orderTotalsService";
import { GarmentManagerDialog } from "../../garments/components/GarmentManagerDialog";
import { OrderEquipmentDialog } from "../../machines/components/OrderEquipmentDialog";
import { LINE_STATUS_LABEL } from "../types";
import { ApplyDiscountDialog } from "./ApplyDiscountDialog";
import { LineDialog } from "./LineDialog";
import { OrderDiscountsPanel } from "./OrderDiscountsPanel";
import { OrderLinesTable } from "./OrderLinesTable";
import { OrderNotesPanel } from "./OrderNotesPanel";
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
  const theme = useTheme();
  const router = useRouter();
  const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
  const detail = useOrderDetail(orderId);
  const discounts = useActiveValidDiscounts();
  const employeesByOrder = useEmployeesByOrder();
  const orderTags = useOrderTags(orderId);
  const events = useOrderEvents(orderId);
  const notify = useUiStore((state) => state.notify);

  const [lineDialog, setLineDialog] = useState<LineDialogState>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [applyDiscountOpen, setApplyDiscountOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [refundTarget, setRefundTarget] = useState<{
    payment: Payment;
    refundedSoFar: number;
  } | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelLineTarget, setCancelLineTarget] = useState<OrderLine | null>(null);
  const [headerMenuAnchor, setHeaderMenuAnchor] = useState<HTMLElement | null>(null);
  const [printAnchor, setPrintAnchor] = useState<HTMLElement | null>(null);
  const [garmentOpen, setGarmentOpen] = useState(false);
  const [equipmentOpen, setEquipmentOpen] = useState(false);
  const [removeDiscountTarget, setRemoveDiscountTarget] = useState<AppliedDiscount | null>(null);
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
      <Stack spacing={{ xs: 2, sm: 3 }}>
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
  const pendingServiceLines = lines.filter(
    (line) =>
      line.lineType === "Service" &&
      line.status !== "Claimed" &&
      line.status !== "Cancelled",
  );
  const canFulfill =
    order.status === "Confirmed" && pendingServiceLines.length === 0 && lines.length > 0;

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
        result.restoredCount > 0
          ? `${order.orderNumber} cancelled. Restored ${result.restoredCount} stock movement(s).`
          : `${order.orderNumber} cancelled.`,
        "success",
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
    const discount = allDiscounts.find((candidate) => candidate.id === applied.discountId);
    if (applied.source === "Automatic" || discount?.isAutomatic) {
      setRemoveDiscountTarget(applied);
      return;
    }
    void run(`discount-${applied.id}`, () => removeDiscount(applied.id), "Discount removed.");
  };

  const handleReorder = (mode: "Reorder" | "Duplicate") =>
    run(
      "duplicate",
      async () => {
        const created = await duplicateOrder(order.id, mode);
        notify(`${mode} draft ${created.orderNumber} created.`, "success");
        router.push(`/modules/laundry/orders/${created.id}` as Route);
      },
      `${mode} draft created.`,
    );

  const handleReopen = () =>
    run("reopen", () => reopenOrder(order.id).then(() => undefined), "Order reopened as draft.");

  const handleRestoreStock = () =>
    run(
      "restore-stock",
      async () => {
        const count = await restoreStockForCancelledOrder(order.id, "Cancellation correction");
        notify(count > 0 ? `Restored ${count} stock movement(s).` : "No unreversed stock movements found.", count > 0 ? "success" : "info");
      },
      "Stock restoration checked.",
    );

  return (
    <Stack spacing={{ xs: 2, sm: 3 }}>
      <PageHeader
        title={order.orderNumber}
        subtitle={`${customer?.name ?? "Archived customer"} · created ${formatDateTime(order.createdAt)}`}
        actions={
          <>
            <OrderStatusChip status={order.status} />
            {isPhone ? (
              <>
                <IconButton
                  aria-label="More order actions"
                  onClick={(event) => setHeaderMenuAnchor(event.currentTarget)}
                >
                  <MoreVertIcon />
                </IconButton>
                <Menu
                  anchorEl={headerMenuAnchor}
                  open={headerMenuAnchor !== null}
                  onClose={() => setHeaderMenuAnchor(null)}
                  anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                  transformOrigin={{ vertical: "top", horizontal: "right" }}
                >
                  <MenuItem
                    component={Link}
                    href={`/modules/laundry/fulfillment?orderId=${order.id}` as Route}
                    onClick={() => setHeaderMenuAnchor(null)}
                  >
                    Fulfillment
                  </MenuItem>
                  <MenuItem
                    onClick={() => {
                      setHeaderMenuAnchor(null);
                      setTeamOpen(true);
                    }}
                  >
                    Manage team
                  </MenuItem>
                  <MenuItem
                    component={Link}
                    href={ORDERS_HREF}
                    onClick={() => setHeaderMenuAnchor(null)}
                  >
                    Back to orders
                  </MenuItem>
                </Menu>
              </>
            ) : (
              <>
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
            )}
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
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Typography variant="caption" color="text.secondary">
              ETA / Due
            </Typography>
            <Typography variant="body2">{order.dueAt ? formatDateTime(order.dueAt) : order.estimatedMinutesTotal ? `${order.estimatedMinutesTotal} min estimate` : "Not set"}</Typography>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Typography variant="caption" color="text.secondary">
              Tracking link
            </Typography>
            <Typography variant="body2" sx={{ wordBreak: "break-all" }}>
              {order.trackingToken ? (
                <Link href={`/modules/laundry/track/${order.trackingToken}` as Route}>Customer tracking page</Link>
              ) : (
                "—"
              )}
            </Typography>
          </Grid>
          <Grid size={{ xs: 12 }}>
            <Typography variant="caption" color="text.secondary">
              Assigned team
            </Typography>
            <Box sx={{ mt: 0.5 }}>
              <EmployeeChips employees={team} emptyLabel="No employees assigned yet" />
            </Box>
          </Grid>
          <Grid size={{ xs: 12 }}>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={1}
              sx={{ justifyContent: "space-between", alignItems: { xs: "flex-start", sm: "center" } }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary">
                  Tags
                </Typography>
                <Box sx={{ mt: 0.5 }}>
                  {orderTags && orderTags.length > 0 ? (
                    <TagChips tags={orderTags} />
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      No tags attached.
                    </Typography>
                  )}
                </Box>
              </Box>
              <Button size="small" variant="outlined" onClick={() => setTagsOpen(true)}>
                Edit tags
              </Button>
            </Stack>
          </Grid>
        </Grid>
      </SectionCard>

      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ flexWrap: "wrap" }}>
        {order.status === "Draft" ? (
          <Button variant="outlined" onClick={() => setSettingsOpen(true)} disabled={busy !== null}>
            Draft settings
          </Button>
        ) : null}
        {order.status === "Confirmed" ? (
          <Button variant="outlined" onClick={() => setSettingsOpen(true)} disabled={busy !== null}>
            Due date / settings
          </Button>
        ) : null}
        {order.status === "Pending" ? (
          <Button variant="contained" onClick={handleConfirm} disabled={busy !== null}>
            {busy === "confirm" ? "Confirming…" : "Confirm order"}
          </Button>
        ) : null}
        {order.status === "Draft" ? (
          <Button
            variant="contained"
            onClick={handlePlace}
            disabled={busy !== null}
          >
            {busy === "place" ? "Placing…" : "Place order"}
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
        {order.status === "Cancelled" ? (
          <Button variant="contained" onClick={handleReopen} disabled={busy !== null}>
            {busy === "reopen" ? "Reopening…" : "Reopen order"}
          </Button>
        ) : null}
        {order.status === "Cancelled" ? (
          <Button variant="outlined" color="warning" onClick={handleRestoreStock} disabled={busy !== null}>
            Restore stock
          </Button>
        ) : null}
        <Button variant="outlined" onClick={(event) => setPrintAnchor(event.currentTarget)} disabled={busy !== null}>
          Print
        </Button>
        <Menu
          anchorEl={printAnchor}
          open={printAnchor !== null}
          onClose={() => setPrintAnchor(null)}
        >
          {(["receipt", "invoice", "slip", "tags"] as const).map((kind) => (
            <MenuItem
              key={kind}
              component={Link}
              href={`/modules/laundry/print/${kind}/${order.id}?auto=1` as Route}
              target="_blank"
              onClick={() => setPrintAnchor(null)}
            >
              {kind === "receipt" ? "Receipt (thermal)" : kind === "invoice" ? "Invoice (A4)" : kind === "slip" ? "Order slip (claim stub)" : "Garment tags"}
            </MenuItem>
          ))}
        </Menu>
        <Button variant="outlined" onClick={() => setGarmentOpen(true)} disabled={busy !== null}>
          Garments
        </Button>
        <Button variant="outlined" onClick={() => setEquipmentOpen(true)} disabled={busy !== null}>
          Equipment
        </Button>
        <Button variant="outlined" onClick={() => void handleReorder("Reorder")} disabled={busy !== null}>
          Reorder
        </Button>
        <Button variant="outlined" onClick={() => void handleReorder("Duplicate")} disabled={busy !== null}>
          Duplicate
        </Button>
      </Stack>

      <Grid container spacing={{ xs: 2, sm: 3 }}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Stack spacing={2}>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={1}
              sx={{
                justifyContent: "space-between",
                alignItems: { xs: "stretch", sm: "center" },
              }}
            >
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
          <Stack spacing={{ xs: 2, sm: 3 }}>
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
              onSyncAutomatic={() =>
                void run(
                  "sync-auto",
                  async () => {
                    await syncAutomaticDiscounts(order.id);
                  },
                  "Automatic promotions evaluated.",
                )
              }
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
                  <Stack spacing={0.25} sx={{ minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {event.message}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      by {event.actorName ?? "System (pre-upgrade)"}
                      {event.orderLineId ? " · line event" : ""}
                    </Typography>
                  </Stack>
                  <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
                    {formatDateTime(event.createdAt)}
                  </Typography>
                </Stack>
              ))}
            </Stack>
          )}
        </Stack>
      </SectionCard>

      <OrderNotesPanel orderId={order.id} />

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
      <OrderTagsDialog
        open={tagsOpen}
        orderId={order.id}
        onClose={() => setTagsOpen(false)}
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
        description="Cancelling reverses any posted stock movements (items and service consumption), releases discount usage and marks non-claimed lines cancelled."
        confirmLabel="Cancel order"
        onConfirm={handleCancel}
        onClose={() => setCancelOpen(false)}
      />
      <ConfirmDialog
        open={cancelLineTarget !== null}
        title="Cancel line"
        description={
          cancelLineTarget
            ? `Cancel ${cancelLineTarget.description}? Any posted stock for this line will be restored and the order totals recalculated.`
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
      <GarmentManagerDialog
        open={garmentOpen}
        orderId={order.id}
        trackingToken={order.trackingToken}
        onClose={() => setGarmentOpen(false)}
      />
      <OrderEquipmentDialog
        open={equipmentOpen}
        orderId={order.id}
        onClose={() => setEquipmentOpen(false)}
      />
      <ReasonDialog
        open={removeDiscountTarget !== null}
        title="Override automatic discount"
        description="Removing an automatic promotion requires a manual override reason. It will stay suppressed on this order."
        label="Override reason"
        confirmLabel="Remove promotion"
        onClose={() => setRemoveDiscountTarget(null)}
        onConfirm={async (reason) => {
          if (!removeDiscountTarget) return;
          await removeDiscount(removeDiscountTarget.id, reason);
          notify("Automatic discount removed.", "success");
        }}
      />
    </Stack>
  );
}
