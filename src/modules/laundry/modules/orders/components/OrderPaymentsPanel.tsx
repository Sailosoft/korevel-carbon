"use client";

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
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from "../../payments/types";

const PAYABLE_STATUSES = new Set(["Pending", "Confirmed", "Fulfilled"]);

const STATUS_TONE: Record<PaymentStatus, StatusTone> = {
  Pending: "info",
  Authorized: "info",
  Paid: "success",
  Failed: "error",
  PartiallyRefunded: "warning",
  Refunded: "neutral",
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
  const financials = computeFinancials(order, payments, refunds);
  const canCollect = PAYABLE_STATUSES.has(order.status) && financials.outstanding > 0;

  return (
    <SectionCard sx={{ p: 2.5 }}>
      <Stack spacing={1.25}>
        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
          <Typography variant="h6" component="h2">
            Payments
          </Typography>
          {canCollect ? (
            <Button size="small" onClick={onCollect}>
              Collect payment
            </Button>
          ) : null}
        </Stack>
        <Typography variant="body2" color="text.secondary">
          {formatMoney(financials.paidTotal)} paid · {formatMoney(financials.refundedTotal)} refunded ·{" "}
          {formatMoney(financials.outstanding)} outstanding
        </Typography>
        <Divider />
        {payments.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No payments recorded.
          </Typography>
        ) : (
          payments.map((payment) => {
            const refundedSoFar = refunds
              .filter((refund) => refund.paymentId === payment.id && refund.status === "Completed")
              .reduce((sum, refund) => sum + refund.amount, 0);
            const remaining = payment.amount - refundedSoFar;
            return (
              <Stack
                key={payment.id}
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
                  </Stack>
                  <Typography variant="caption" color="text.secondary">
                    {formatDateTime(payment.paidAt)}
                    {refundedSoFar > 0 ? ` · ${formatMoney(refundedSoFar)} refunded` : ""}
                    {payment.transactionReference ? ` · ${payment.transactionReference}` : ""}
                  </Typography>
                </Stack>
                {remaining > 0 ? (
                  <Button size="small" color="warning" onClick={() => onRefund(payment, refundedSoFar)}>
                    Refund
                  </Button>
                ) : null}
              </Stack>
            );
          })
        )}
      </Stack>
    </SectionCard>
  );
}
