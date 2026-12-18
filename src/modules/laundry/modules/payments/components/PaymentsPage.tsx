"use client";

import { useMemo, useState } from "react";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { formatMoney } from "../../../lib/money";
import { PageHeader } from "../../../shared/components/PageHeader";
import { SectionCard } from "../../../shared/components/SectionCard";
import { StatCard } from "../../../shared/components/StatCard";
import { useUiStore } from "../../../stores/uiStore";
import { usePermission } from "../../auth/hooks/useAuth";
import type { Refund } from "../../../db/types";
import { usePaymentLedger } from "../hooks/usePayments";
import { approveRefund, completeRefund, rejectRefund } from "../services/paymentService";
import { PaymentLedgerTable } from "./PaymentLedgerTable";
import { ReasonDialog } from "./PaymentDialogs";

export function PaymentsPage() {
  const rows = usePaymentLedger();
  const notify = useUiStore((state) => state.notify);
  const canApprove = usePermission("payments.refund.approve");
  const [rejectTarget, setRejectTarget] = useState<Refund | null>(null);

  const pendingRefunds = useMemo(
    () =>
      (rows ?? [])
        .flatMap((row) => row.refunds.map((refund) => ({ refund, row })))
        .filter(({ refund }) => refund.status === "Requested" || refund.status === "Approved"),
    [rows],
  );

  const run = async (action: () => Promise<unknown>, message: string) => {
    try {
      await action();
      notify(message, "success");
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : String(cause), "error");
    }
  };

  const totals = useMemo(() => {
    const collected = (rows ?? [])
      .filter((row) => row.payment.status !== "Voided" && row.payment.status !== "Failed" && row.payment.paidAt !== null)
      .reduce((sum, row) => sum + row.payment.amount, 0);
    const refunded = (rows ?? []).reduce((sum, row) => sum + row.refunded, 0);
    return { collected, refunded, net: collected - refunded };
  }, [rows]);

  return (
    <Stack spacing={{ xs: 2, sm: 3 }}>
      <PageHeader
        title="Payments"
        subtitle="Payment ledger with statuses. Collect, capture, void and manage refund approvals from order detail and here."
      />
      <Grid container spacing={{ xs: 2, sm: 3 }}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <StatCard label="Collected" value={formatMoney(totals.collected)} hint="All recorded payments" accent="#0f766e" />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <StatCard label="Refunded" value={formatMoney(totals.refunded)} hint="Completed refunds" accent="#b45309" />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <StatCard label="Net collected" value={formatMoney(totals.net)} hint="Collected minus refunded" accent="#0369a1" />
        </Grid>
      </Grid>
      {pendingRefunds.length > 0 ? (
        <SectionCard sx={{ p: 2.5 }}>
          <Stack spacing={1.25}>
            <Typography variant="h6">Refund approvals ({pendingRefunds.length})</Typography>
            {pendingRefunds.map(({ refund, row }) => (
              <Stack
                key={refund.id}
                direction={{ xs: "column", sm: "row" }}
                spacing={1}
                sx={{ justifyContent: "space-between", alignItems: { xs: "flex-start", sm: "center" } }}
              >
                <Stack spacing={0}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 0.5 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {formatMoney(refund.amount)} · {row.orderNumber} · {row.customerName}
                    </Typography>
                    <Chip size="small" label={refund.status} variant="outlined" />
                  </Stack>
                  <Typography variant="caption" color="text.secondary">
                    Requested by {refund.requestedByName ?? "—"}
                    {refund.reason ? ` · ${refund.reason}` : ""}
                    {refund.approvedByName ? ` · approved by ${refund.approvedByName}` : ""}
                  </Typography>
                </Stack>
                {canApprove ? (
                  <Stack direction="row" spacing={0.75} sx={{ flexWrap: "wrap", gap: 0.75 }}>
                    {refund.status === "Requested" ? (
                      <Button size="small" variant="contained" onClick={() => void run(() => approveRefund(refund.id), "Refund approved.")}>
                        Approve
                      </Button>
                    ) : null}
                    {refund.status === "Approved" ? (
                      <Button size="small" variant="contained" onClick={() => void run(() => completeRefund(refund.id), "Refund issued.")}>
                        Issue refund
                      </Button>
                    ) : null}
                    <Button size="small" color="error" onClick={() => setRejectTarget(refund)}>
                      Reject
                    </Button>
                  </Stack>
                ) : null}
              </Stack>
            ))}
          </Stack>
        </SectionCard>
      ) : null}
      <PaymentLedgerTable rows={rows ?? []} loading={rows === undefined} />
      <Typography variant="body2" color="text.secondary">
        {rows?.length ?? 0} payment(s) from non-deleted orders
      </Typography>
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
    </Stack>
  );
}
