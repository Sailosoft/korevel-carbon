"use client";

import { useState } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { Order, Payment, PaymentStatus, Refund } from "../../../db/types";
import { formatDateTime } from "../../../lib/format";
import { formatMoney } from "../../../lib/money";
import { computeFinancials } from "../../../lib/totals";
import { SectionCard } from "../../../shared/components/SectionCard";
import { StatusChip, type StatusTone } from "../../../shared/components/StatusChip";
import { useUiStore } from "../../../stores/uiStore";
import { usePermission } from "../../auth/hooks/useAuth";
import {
  approveRefund,
  capturePayment,
  completeRefund,
  rejectRefund,
  voidPayment,
} from "../../payments/services/paymentService";
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from "../../payments/types";
import { ReasonDialog } from "../../payments/components/PaymentDialogs";

const PAYABLE_STATUSES = new Set(["Pending", "Confirmed", "Fulfilled"]);

const STATUS_TONE: Record<PaymentStatus, StatusTone> = {
  Pending: "info",
  Authorized: "info",
  Paid: "success",
  Failed: "error",
  PartiallyRefunded: "warning",
  Refunded: "neutral",
  Voided: "neutral",
};

type OrderPaymentsPanelProps = {
  order: Order;
  payments: Payment[];
  refunds: Refund[];
  onCollect: () => void;
  onRefund: (payment: Payment, refundedSoFar: number) => void;
};

export function OrderPaymentsPanel({
  order,
  payments,
  refunds,
  onCollect,
  onRefund,
}: OrderPaymentsPanelProps) {
  const notify = useUiStore((state) => state.notify);
  const canCollect = usePermission("payments.collect");
  const canVoid = usePermission("payments.void");
  const canApprove = usePermission("payments.refund.approve");
  const canRequest = usePermission("payments.refund.request");
  const [voidTarget, setVoidTarget] = useState<{ payment: Payment; recollect: boolean } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Refund | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const financials = computeFinancials(order, payments, refunds);
  const canAddPayment = PAYABLE_STATUSES.has(order.status) && financials.outstanding > 0;

  const act = async (key: string, action: () => Promise<void>) => {
    if (busyId !== null) return;
    setBusyId(key);
    try {
      await action();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : String(cause), "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleCapture = (payment: Payment) =>
    act(`capture-${payment.id}`, async () => {
      await capturePayment(payment.id);
      notify("Payment captured.", "success");
    });

  const handleVoid = async (payment: Payment, reason: string, recollect: boolean) => {
    await voidPayment(payment.id, reason);
    notify("Payment voided.", "success");
    if (recollect) onCollect();
  };

  const handleApprove = (refund: Refund) =>
    act(`approve-${refund.id}`, async () => {
      await approveRefund(refund.id);
      notify("Refund approved.", "success");
    });

  const handleComplete = (refund: Refund) =>
    act(`complete-${refund.id}`, async () => {
      await completeRefund(refund.id);
      notify("Refund issued.", "success");
    });

  return (
    <SectionCard sx={{ p: 2.5 }}>
      <Stack spacing={1.25}>
        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
          <Typography variant="h6" component="h2">
            Payments
          </Typography>
          {canCollect && canAddPayment ? (
            <Button size="small" onClick={onCollect}>
              Collect payment
            </Button>
          ) : null}
        </Stack>
        <Typography variant="body2" color="text.secondary">
          {formatMoney(financials.paidTotal)} paid · {formatMoney(financials.refundedTotal)} refunded ·{" "}
          {formatMoney(financials.outstanding)} outstanding
        </Typography>
        {financials.authorizedTotal > 0 || financials.pendingTotal > 0 ? (
          <Alert severity="info" icon={false} sx={{ py: 0.25 }}>
            {formatMoney(financials.authorizedTotal)} authorized · {formatMoney(financials.pendingTotal)} pending collection
          </Alert>
        ) : null}
        <Divider />
        {payments.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No payments recorded.
          </Typography>
        ) : (
          payments.map((payment) => {
            const paymentRefunds = refunds.filter((refund) => refund.paymentId === payment.id);
            const refundedSoFar = paymentRefunds
              .filter((refund) => refund.status === "Completed")
              .reduce((sum, refund) => sum + refund.amount, 0);
            const remaining = payment.amount - refundedSoFar;
            const captured =
              payment.status === "Paid" ||
              payment.status === "PartiallyRefunded" ||
              payment.status === "Refunded";
            return (
              <Stack
                key={payment.id}
                spacing={1}
                sx={{ pb: 1, borderBottom: 1, borderColor: "divider" }}
              >
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  spacing={1}
                  sx={{ justifyContent: "space-between", alignItems: { xs: "flex-start", sm: "center" } }}
                >
                  <Stack spacing={0.25}>
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 0.5 }}
                    >
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {formatMoney(payment.amount)} · {PAYMENT_METHOD_LABEL[payment.method]}
                      </Typography>
                      <StatusChip
                        label={PAYMENT_STATUS_LABEL[payment.status]}
                        tone={STATUS_TONE[payment.status]}
                        variant="outlined"
                      />
                      {payment.isDeposit ? <StatusChip label="Deposit" tone="info" variant="outlined" /> : null}
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      {formatDateTime(payment.paidAt ?? payment.createdAt)}
                      {refundedSoFar > 0 ? ` · ${formatMoney(refundedSoFar)} refunded` : ""}
                      {payment.tenderedAmount ? ` · tendered ${formatMoney(payment.tenderedAmount)}` : ""}
                      {payment.changeAmount ? ` · change ${formatMoney(payment.changeAmount)}` : ""}
                      {payment.transactionReference ? ` · ${payment.transactionReference}` : ""}
                      {payment.voidReason ? ` · void: ${payment.voidReason}` : ""}
                    </Typography>
                  </Stack>
                  <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap", gap: 0.5 }}>
                    {canCollect && (payment.status === "Pending" || payment.status === "Authorized") ? (
                      <Button size="small" onClick={() => handleCapture(payment)} disabled={busyId !== null}>
                        Capture
                      </Button>
                    ) : null}
                    {canVoid &&
                    (payment.status === "Pending" || payment.status === "Authorized" || payment.status === "Paid") &&
                    !paymentRefunds.some((refund) => refund.status === "Completed" || refund.status === "Requested" || refund.status === "Approved") ? (
                      <>
                        <Button
                          size="small"
                          color="warning"
                          onClick={() => setVoidTarget({ payment, recollect: false })}
                          disabled={busyId !== null}
                        >
                          Void
                        </Button>
                        {canCollect && captured ? (
                          <Button
                            size="small"
                            color="warning"
                            onClick={() => setVoidTarget({ payment, recollect: true })}
                            disabled={busyId !== null}
                          >
                            Void &amp; recollect
                          </Button>
                        ) : null}
                      </>
                    ) : null}
                    {canRequest && captured && remaining > 0 ? (
                      <Button size="small" color="warning" onClick={() => onRefund(payment, refundedSoFar)}>
                        Refund
                      </Button>
                    ) : null}
                  </Stack>
                </Stack>
                {paymentRefunds.length > 0 ? (
                  <Stack spacing={0.75} sx={{ pl: { xs: 0, sm: 1.5 } }}>
                    {paymentRefunds.map((refund) => (
                      <Stack
                        key={refund.id}
                        direction={{ xs: "column", sm: "row" }}
                        spacing={1}
                        sx={{ justifyContent: "space-between", alignItems: { xs: "flex-start", sm: "center" } }}
                      >
                        <Stack spacing={0}>
                          <Typography variant="body2">
                            Refund {formatMoney(refund.amount)} · {refund.status}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            Requested by {refund.requestedByName ?? "—"} {formatDateTime(refund.requestedAt ?? refund.createdAt)}
                            {refund.approvedByName ? ` · approved by ${refund.approvedByName}` : ""}
                            {refund.rejectionReason ? ` · rejected: ${refund.rejectionReason}` : ""}
                            {refund.reason ? ` · reason: ${refund.reason}` : ""}
                          </Typography>
                        </Stack>
                        {canApprove ? (
                          <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap", gap: 0.5 }}>
                            {refund.status === "Requested" ? (
                              <>
                                <Button size="small" onClick={() => handleApprove(refund)} disabled={busyId !== null}>
                                  Approve
                                </Button>
                                <Button size="small" color="error" onClick={() => setRejectTarget(refund)} disabled={busyId !== null}>
                                  Reject
                                </Button>
                              </>
                            ) : null}
                            {refund.status === "Approved" ? (
                              <>
                                <Button size="small" variant="contained" onClick={() => handleComplete(refund)} disabled={busyId !== null}>
                                  Issue refund
                                </Button>
                                <Button size="small" color="error" onClick={() => setRejectTarget(refund)} disabled={busyId !== null}>
                                  Reject
                                </Button>
                              </>
                            ) : null}
                          </Stack>
                        ) : null}
                      </Stack>
                    ))}
                  </Stack>
                ) : null}
              </Stack>
            );
          })
        )}
      </Stack>

      <ReasonDialog
        open={voidTarget !== null}
        title={voidTarget?.recollect ? "Void & recollect payment" : "Void payment"}
        description={
          voidTarget
            ? `${formatMoney(voidTarget.payment.amount)} ${PAYMENT_METHOD_LABEL[voidTarget.payment.method]}. Voiding keeps an audit trail and increases the outstanding balance.`
            : undefined
        }
        label="Reason for voiding"
        confirmLabel={voidTarget?.recollect ? "Void & collect again" : "Void payment"}
        onClose={() => setVoidTarget(null)}
        onConfirm={async (reason) => {
          if (!voidTarget) return;
          await handleVoid(voidTarget.payment, reason, voidTarget.recollect);
        }}
      />
      <ReasonDialog
        open={rejectTarget !== null}
        title="Reject refund request"
        description={rejectTarget ? `Reject refund of ${formatMoney(rejectTarget.amount)}?` : undefined}
        label="Rejection reason"
        confirmLabel="Reject refund"
        onClose={() => setRejectTarget(null)}
        onConfirm={async (reason) => {
          if (!rejectTarget) return;
          await rejectRefund(rejectTarget.id, reason);
          notify("Refund rejected.", "success");
        }}
      />
    </SectionCard>
  );
}
