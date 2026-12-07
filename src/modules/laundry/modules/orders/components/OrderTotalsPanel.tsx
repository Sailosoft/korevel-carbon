"use client";

import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { AppliedDiscount, Order, OrderLine, Payment, Refund } from "../../../db/types";
import { formatMoney } from "../../../lib/money";
import { computeFinancials, computeOrderTotals } from "../../../lib/totals";
import { SectionCard } from "../../../shared/components/SectionCard";

type OrderTotalsPanelProps = {
  order: Order;
  lines: OrderLine[];
  appliedDiscounts: AppliedDiscount[];
  payments: Payment[];
  refunds: Refund[];
};

function Row({
  label,
  value,
  strong = false,
  tone,
}: {
  label: string;
  value: string;
  strong?: boolean;
  tone?: "success" | "warning";
}) {
  return (
    <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "baseline" }}>
      <Typography variant={strong ? "subtitle2" : "body2"} color={strong ? "text.primary" : "text.secondary"}>
        {label}
      </Typography>
      <Typography
        variant={strong ? "subtitle1" : "body2"}
        sx={{
          fontWeight: strong ? 800 : 600,
          color: tone === "success" ? "success.main" : tone === "warning" ? "warning.main" : "inherit",
        }}
      >
        {value}
      </Typography>
    </Stack>
  );
}

export function OrderTotalsPanel({
  order,
  lines,
  appliedDiscounts,
  payments,
  refunds,
}: OrderTotalsPanelProps) {
  const totals = computeOrderTotals(order, lines, appliedDiscounts);
  const financials = computeFinancials(order, payments, refunds);

  return (
    <SectionCard sx={{ p: 2.5 }}>
      <Stack spacing={1.25}>
        <Typography variant="h6" component="h2">
          Totals
        </Typography>
        <Divider />
        <Row label="Subtotal (net)" value={formatMoney(totals.subtotal)} />
        <Row label="Line discounts" value={formatMoney(totals.lineDiscountTotal)} />
        <Row label="Order discounts" value={formatMoney(totals.discountTotal)} />
        <Row label="Tax" value={formatMoney(totals.taxTotal)} />
        <Row label="Shipping" value={formatMoney(order.shippingFee)} />
        <Divider />
        <Row label="Total" value={formatMoney(totals.total)} strong />
        <Divider />
        <Row label="Paid" value={formatMoney(financials.paidTotal)} tone="success" />
        <Row label="Refunded" value={formatMoney(financials.refundedTotal)} />
        <Row
          label="Outstanding"
          value={formatMoney(financials.outstanding)}
          strong
          tone={financials.outstanding > 0 ? "warning" : "success"}
        />
      </Stack>
    </SectionCard>
  );
}
