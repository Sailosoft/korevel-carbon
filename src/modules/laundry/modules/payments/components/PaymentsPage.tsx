"use client";

import { useMemo } from "react";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { formatMoney } from "../../../lib/money";
import { PageHeader } from "../../../shared/components/PageHeader";
import { StatCard } from "../../../shared/components/StatCard";
import { usePaymentLedger } from "../hooks/usePayments";
import { PaymentLedgerTable } from "./PaymentLedgerTable";

export function PaymentsPage() {
  const rows = usePaymentLedger();

  const totals = useMemo(() => {
    const collected = (rows ?? []).reduce((sum, row) => sum + row.payment.amount, 0);
    const refunded = (rows ?? []).reduce((sum, row) => sum + row.refunded, 0);
    return { collected, refunded, net: collected - refunded };
  }, [rows]);

  return (
    <Stack spacing={{ xs: 2, sm: 3 }}>
      <PageHeader
        title="Payments"
        subtitle="Read-only finance ledger. Collect payments and issue refunds from an order's detail page."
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
      <PaymentLedgerTable rows={rows ?? []} loading={rows === undefined} />
      <Typography variant="body2" color="text.secondary">
        {rows?.length ?? 0} payment(s) from non-deleted orders
      </Typography>
    </Stack>
  );
}
