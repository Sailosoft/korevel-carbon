"use client";

import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type {
  AppSettings,
  CashDrawerSession,
  Customer,
  CustomerContact,
  Garment,
  Order,
  OrderLine,
  Payment,
  Refund,
} from "../../../db/types";
import { formatDateTime } from "../../../lib/format";
import { formatMoney } from "../../../lib/money";
import { computeFinancials } from "../../../lib/totals";
import { PAYMENT_METHOD_LABEL } from "../../payments/types";
import { BarcodeSvg, QrCodeSvg } from "./Codes";

function storeHeader(settings: AppSettings) {
  const lines = [
    settings.addressLine1,
    settings.addressLine2,
    [settings.city, settings.region, settings.postalCode].filter(Boolean).join(", "),
  ].filter((value) => value.trim() !== "");
  return (
    <Stack spacing={0.25} sx={{ alignItems: "center", textAlign: "center" }}>
      <Typography variant="h6" sx={{ fontWeight: 800, lineHeight: 1.1 }}>{settings.storeName}</Typography>
      {lines.map((line) => (
        <Typography key={line} variant="caption">{line}</Typography>
      ))}
      <Typography variant="caption">
        {[settings.phone, settings.email].filter(Boolean).join(" · ")}
      </Typography>
      {settings.taxId ? <Typography variant="caption">{settings.taxLabel} ID: {settings.taxId}</Typography> : null}
    </Stack>
  );
}

function PrintToolbar({ title, backHref }: { title: string; backHref?: string }) {
  return (
    <Stack
      className="no-print"
      direction="row"
      spacing={1}
      sx={{ p: 2, justifyContent: "space-between", alignItems: "center", bgcolor: "grey.50", borderBottom: 1, borderColor: "divider" }}
    >
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{title}</Typography>
      <Stack direction="row" spacing={1}>
        {backHref ? (
          <Button href={backHref} color="inherit" size="small">Back</Button>
        ) : null}
        <Button variant="contained" size="small" onClick={() => window.print()}>Print</Button>
      </Stack>
    </Stack>
  );
}

type PrintShellProps = {
  title: string;
  backHref?: string;
  width?: string;
  children: ReactNode;
};

export function PrintShell({ title, backHref, width = "80mm", children }: PrintShellProps) {
  return (
    <Box sx={{ minHeight: "100dvh", bgcolor: { xs: "white", print: "white" } }}>
      <PrintToolbar title={title} backHref={backHref} />
      <Box
        sx={{
          width: { xs: "100%", sm: width },
          maxWidth: "100%",
          mx: "auto",
          p: { xs: 2, sm: 2.5 },
          color: "black",
          bgcolor: "white",
          fontSize: 12,
          "@media print": {
            width,
            maxWidth: "100%",
            p: 0,
            boxShadow: "none",
          },
        }}
      >
        {children}
      </Box>
    </Box>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <Stack direction="row" sx={{ justifyContent: "space-between", gap: 2 }}>
      <Typography sx={{ fontSize: 12, fontWeight: strong ? 700 : 400 }}>{label}</Typography>
      <Typography sx={{ fontSize: 12, fontWeight: strong ? 700 : 400 }}>{value}</Typography>
    </Stack>
  );
}

type OrderPrintProps = {
  order: Order;
  customer: Customer | null;
  contacts: CustomerContact[];
  lines: OrderLine[];
  payments: Payment[];
  refunds: Refund[];
  garments?: Garment[];
  settings: AppSettings;
};

export function ReceiptView({ order, customer, lines, payments, refunds, settings }: OrderPrintProps) {
  const financials = computeFinancials(order, payments, refunds);
  const activeLines = lines.filter((line) => line.deletedAt === null && line.status !== "Cancelled");
  const captured = payments.filter(
    (payment) =>
      payment.paidAt !== null &&
      (payment.status === "Paid" || payment.status === "PartiallyRefunded" || payment.status === "Refunded"),
  );
  return (
    <PrintShell title={`Receipt · ${order.orderNumber}`} backHref={`/modules/laundry/orders/${order.id}`} width="80mm">
      <Stack spacing={1}>
        {storeHeader(settings)}
        <Divider />
        <Row label="Receipt / Order" value={order.orderNumber} strong />
        <Row label="Date" value={formatDateTime(order.createdAt)} />
        <Row label="Customer" value={customer?.name ?? "Walk-in"} />
        <Divider />
        {activeLines.map((line) => (
          <Stack key={line.id} spacing={0}>
            <Row label={`${line.count} × ${line.description}`} value={formatMoney(line.lineTotal)} />
            <Typography sx={{ fontSize: 10, color: "text.secondary", pl: 0 }}>
              {formatMoney(line.unitPriceSnapshot)} each · tax {line.taxRate}%
            </Typography>
          </Stack>
        ))}
        <Divider />
        <Row label="Subtotal" value={formatMoney(order.subtotal)} />
        {order.discountTotal > 0 ? <Row label="Discounts" value={`-${formatMoney(order.discountTotal)}`} /> : null}
        {order.taxTotal > 0 ? <Row label={`${settings.taxLabel} (${order.currency})`} value={formatMoney(order.taxTotal)} /> : null}
        {order.shippingFee > 0 ? <Row label="Delivery" value={formatMoney(order.shippingFee)} /> : null}
        <Row label="Total" value={formatMoney(order.total)} strong />
        <Divider />
        {captured.map((payment) => (
          <Box key={payment.id}>
            <Row label={`${PAYMENT_METHOD_LABEL[payment.method]}${payment.isDeposit ? " (deposit)" : ""}`} value={formatMoney(payment.amount)} />
            {payment.tenderedAmount ? <Row label="Cash tendered" value={formatMoney(payment.tenderedAmount)} /> : null}
            {payment.changeAmount ? <Row label="Change" value={formatMoney(payment.changeAmount)} /> : null}
          </Box>
        ))}
        {financials.refundedTotal > 0 ? <Row label="Refunded" value={formatMoney(financials.refundedTotal)} /> : null}
        <Row label="Amount paid" value={formatMoney(financials.paidTotal - financials.refundedTotal)} />
        <Row label="Balance due" value={formatMoney(financials.outstanding)} strong />
        <Divider />
        <Typography sx={{ fontSize: 10, textAlign: "center", whiteSpace: "pre-line" }}>{settings.receiptFooter}</Typography>
        {order.dueAt ? <Typography sx={{ fontSize: 10, textAlign: "center" }}>Ready: {formatDateTime(order.dueAt ?? null)}</Typography> : null}
      </Stack>
    </PrintShell>
  );
}

export function InvoiceView({ order, customer, contacts, lines, payments, refunds, settings }: OrderPrintProps) {
  const financials = computeFinancials(order, payments, refunds);
  const activeLines = lines.filter((line) => line.deletedAt === null && line.status !== "Cancelled");
  const taxByRate = new Map<number, { net: number; tax: number }>();
  for (const line of activeLines) {
    const entry = taxByRate.get(line.taxRate) ?? { net: 0, tax: 0 };
    entry.net += line.lineTotal - line.taxAmount;
    entry.tax += line.taxAmount;
    taxByRate.set(line.taxRate, entry);
  }
  return (
    <PrintShell title={`Invoice · ${order.orderNumber}`} backHref={`/modules/laundry/orders/${order.id}`} width="210mm">
      <Stack spacing={2}>
        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <Box sx={{ flex: 1 }}>{storeHeader(settings)}</Box>
          <Box sx={{ textAlign: "right" }}>
            <Typography variant="h5" sx={{ fontWeight: 800, letterSpacing: 1 }}>INVOICE</Typography>
            <Typography sx={{ fontSize: 12 }}>{order.orderNumber}</Typography>
            <Typography sx={{ fontSize: 11 }}>{formatDateTime(order.createdAt)}</Typography>
            <Typography sx={{ fontSize: 11 }}>Status: {order.status}</Typography>
          </Box>
        </Stack>
        <Divider />
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ justifyContent: "space-between" }}>
          <Box>
            <Typography sx={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase" }}>Bill to</Typography>
            <Typography sx={{ fontSize: 13, fontWeight: 700 }}>{customer?.name ?? "Walk-in customer"}</Typography>
            {customer?.email ? <Typography sx={{ fontSize: 11 }}>{customer.email}</Typography> : null}
            {contacts.slice(0, 2).map((contact) => (
              <Typography key={contact.id} sx={{ fontSize: 11 }}>{contact.contactNumber}</Typography>
            ))}
          </Box>
          <Box>
            <Typography sx={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase" }}>Fulfillment</Typography>
            <Typography sx={{ fontSize: 11 }}>Confirmed: {formatDateTime(order.confirmedAt)}</Typography>
            <Typography sx={{ fontSize: 11 }}>Fulfilled: {formatDateTime(order.fulfilledAt)}</Typography>
            <Typography sx={{ fontSize: 11 }}>Due: {formatDateTime(order.dueAt ?? null)}</Typography>
          </Box>
        </Stack>
        <Box component="table" sx={{ width: "100%", borderCollapse: "collapse", fontSize: 11, "& th, & td": { borderBottom: "1px solid #ddd", py: 0.75, px: 0.5, textAlign: "left" }, "& td.num, & th.num": { textAlign: "right" } }}>
          <thead>
            <tr><th>Description</th><th className="num">Qty</th><th className="num">Unit</th><th className="num">Discount</th><th className="num">Tax</th><th className="num">Total</th></tr>
          </thead>
          <tbody>
            {activeLines.map((line) => (
              <tr key={line.id}>
                <td>{line.description} <span style={{ color: "#777" }}>({line.lineType})</span></td>
                <td className="num">{line.count}</td>
                <td className="num">{formatMoney(line.unitPriceSnapshot)}</td>
                <td className="num">{formatMoney(line.discountAmount)}</td>
                <td className="num">{formatMoney(line.taxAmount)} ({line.taxRate}%)</td>
                <td className="num">{formatMoney(line.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </Box>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={3} sx={{ justifyContent: "space-between" }}>
          <Box>
            <Typography sx={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase" }}>Tax breakdown</Typography>
            {Array.from(taxByRate.entries()).map(([rate, entry]) => (
              <Typography key={rate} sx={{ fontSize: 11 }}>
                {rate}% on {formatMoney(entry.net)}: {formatMoney(entry.tax)}
              </Typography>
            ))}
            {taxByRate.size === 0 ? <Typography sx={{ fontSize: 11 }}>No tax</Typography> : null}
          </Box>
          <Stack spacing={0.25} sx={{ minWidth: 230 }}>
            <Row label="Subtotal" value={formatMoney(order.subtotal)} />
            <Row label="Discounts" value={`-${formatMoney(order.discountTotal)}`} />
            <Row label={`${settings.taxLabel}`} value={formatMoney(order.taxTotal)} />
            <Row label="Shipping" value={formatMoney(order.shippingFee)} />
            <Divider />
            <Row label="Total" value={formatMoney(order.total)} strong />
            <Row label="Paid" value={formatMoney(financials.paidTotal)} />
            <Row label="Refunded" value={formatMoney(financials.refundedTotal)} />
            <Row label="Balance due" value={formatMoney(financials.outstanding)} strong />
          </Stack>
        </Stack>
        {payments.length > 0 ? (
          <Box>
            <Typography sx={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase" }}>Payments</Typography>
            {payments.map((payment) => (
              <Typography key={payment.id} sx={{ fontSize: 11 }}>
                {formatDateTime(payment.paidAt ?? payment.createdAt)} · {PAYMENT_METHOD_LABEL[payment.method]} · {formatMoney(payment.amount)} · {payment.status}
                {payment.transactionReference ? ` · ${payment.transactionReference}` : ""}
              </Typography>
            ))}
          </Box>
        ) : null}
        <Divider />
        <Typography sx={{ fontSize: 10, whiteSpace: "pre-line" }}>{settings.invoiceFooter}</Typography>
      </Stack>
    </PrintShell>
  );
}

export function OrderSlipView({ order, customer, contacts, lines, payments, refunds, garments = [], settings }: OrderPrintProps) {
  const financials = computeFinancials(order, payments, refunds);
  const activeLines = lines.filter((line) => line.deletedAt === null && line.status !== "Cancelled");
  const trackingUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/modules/laundry/track/${order.trackingToken ?? order.id}`;
  const mainContact = contacts.find((contact) => contact.isMain) ?? contacts[0];
  return (
    <PrintShell title={`Order slip · ${order.orderNumber}`} backHref={`/modules/laundry/orders/${order.id}`} width="148mm">
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={2} sx={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <Box sx={{ flex: 1 }}>{storeHeader(settings)}</Box>
          <Box sx={{ textAlign: "center" }}>
            <QrCodeSvg value={trackingUrl} size={92} />
            <Typography sx={{ fontSize: 9 }}>Track: {order.trackingToken ?? order.id}</Typography>
          </Box>
        </Stack>
        <Divider />
        <Stack direction="row" sx={{ justifyContent: "space-between" }}>
          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 800 }}>{order.orderNumber}</Typography>
            <Typography sx={{ fontSize: 11 }}>Customer: {customer?.name ?? "Walk-in"}</Typography>
            {mainContact ? <Typography sx={{ fontSize: 11 }}>Contact: {mainContact.contactNumber}</Typography> : null}
          </Box>
          <Box sx={{ textAlign: "right" }}>
            <Typography sx={{ fontSize: 11 }}>Created: {formatDateTime(order.createdAt)}</Typography>
            <Typography sx={{ fontSize: 11, fontWeight: 700 }}>Due: {formatDateTime(order.dueAt ?? null)}</Typography>
            <Typography sx={{ fontSize: 11 }}>Status: {order.status}</Typography>
          </Box>
        </Stack>
        <Divider />
        <Stack spacing={0.5}>
          {activeLines.map((line) => {
            const tags = garments.filter((garment) => garment.orderLineId === line.id).map((garment) => garment.tagCode);
            return (
              <Box key={line.id}>
                <Row label={`${line.count} × ${line.description}`} value={formatMoney(line.lineTotal)} />
                {tags.length > 0 ? (
                  <Typography sx={{ fontSize: 9, color: "text.secondary" }}>Tags: {tags.join(", ")}</Typography>
                ) : null}
                <Typography sx={{ fontSize: 9, color: "text.secondary" }}>Line status: {line.status} · est. {line.estimatedMinutesSnapshot ?? 0} min</Typography>
              </Box>
            );
          })}
        </Stack>
        <Divider />
        <Row label="Total" value={formatMoney(order.total)} strong />
        <Row label="Paid" value={formatMoney(financials.paidTotal - financials.refundedTotal)} />
        <Row label="Balance" value={formatMoney(financials.outstanding)} strong />
        <Divider />
        <Typography sx={{ fontSize: 10, textAlign: "center", whiteSpace: "pre-line" }}>{settings.slipFooter}</Typography>
        <Divider sx={{ borderStyle: "dashed" }} />
        <Typography sx={{ fontSize: 10, textAlign: "center", fontWeight: 700 }}>CLAIM STUB — {order.orderNumber}</Typography>
        <Stack direction="row" spacing={1} sx={{ justifyContent: "center", alignItems: "center" }}>
          <QrCodeSvg value={trackingUrl} size={56} />
          <Stack spacing={0}>
            <Typography sx={{ fontSize: 10 }}>{customer?.name ?? "Walk-in"}</Typography>
            <Typography sx={{ fontSize: 10 }}>Due: {formatDateTime(order.dueAt ?? null)}</Typography>
            <Typography sx={{ fontSize: 10 }}>Balance: {formatMoney(financials.outstanding)}</Typography>
          </Stack>
        </Stack>
      </Stack>
    </PrintShell>
  );
}

export function GarmentTagLabels({ order, customer, lines, garments = [], settings }: OrderPrintProps) {
  const trackingBase = `${typeof window !== "undefined" ? window.location.origin : ""}/modules/laundry/track/${order.trackingToken ?? order.id}`;
  const linesById = new Map(lines.map((line) => [line.id, line]));
  const visible = garments.filter((garment) => garment.deletedAt === null);
  return (
    <PrintShell title={`Garment tags · ${order.orderNumber}`} backHref={`/modules/laundry/orders/${order.id}`} width="180mm">
      <Stack spacing={1.5}>
        <Stack direction="row" sx={{ justifyContent: "space-between" }}>
          <Typography sx={{ fontWeight: 700 }}>{settings.storeName} — Garment tags</Typography>
          <Typography sx={{ fontSize: 11 }}>{order.orderNumber} · {customer?.name ?? "Walk-in"}</Typography>
        </Stack>
        {visible.length === 0 ? (
          <Typography>No garments have been tagged for this order yet.</Typography>
        ) : (
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1.25 }}>
            {visible.map((garment) => {
              const line = linesById.get(garment.orderLineId);
              return (
                <Box key={garment.id} sx={{ border: "1px solid #333", borderRadius: 1, p: 1, breakInside: "avoid" }}>
                  <Stack direction="row" spacing={1} sx={{ justifyContent: "space-between", alignItems: "center" }}>
                    <QrCodeSvg value={`${trackingBase}?tag=${encodeURIComponent(garment.tagCode)}`} size={72} />
                    <Stack spacing={0} sx={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontSize: 11, fontWeight: 800 }}>{settings.storeName}</Typography>
                      <Typography sx={{ fontSize: 10 }}>{order.orderNumber} · {line?.description ?? garment.description}</Typography>
                      <Typography sx={{ fontSize: 10 }}>{[garment.color, garment.size, garment.brand].filter(Boolean).join(" / ") || "—"}</Typography>
                      <Box sx={{ mt: 0.5, "& svg": { maxWidth: "100%", height: 34 } }}>
                        <BarcodeSvg value={garment.tagCode} height={26} width={1.5} />
                      </Box>
                    </Stack>
                  </Stack>
                </Box>
              );
            })}
          </Box>
        )}
      </Stack>
    </PrintShell>
  );
}

export function ZReportView({ session, settings }: { session: CashDrawerSession; settings: AppSettings }) {
  const summary = session.summary;
  if (!summary) {
    return (
      <PrintShell title="Z-Report" backHref="/modules/laundry/cash-drawer" width="80mm">
        <Typography>This session has no closing snapshot.</Typography>
      </PrintShell>
    );
  }
  return (
    <PrintShell title="Z-Report" backHref="/modules/laundry/cash-drawer" width="80mm">
      <Stack spacing={1}>
        {storeHeader(settings)}
        <Divider />
        <Typography sx={{ fontSize: 13, fontWeight: 800, textAlign: "center" }}>END-OF-DAY Z-REPORT</Typography>
        <Row label="Opened" value={formatDateTime(session.openedAt)} />
        <Row label="Opened by" value={session.openedByActorName} />
        <Row label="Closed" value={formatDateTime(session.closedAt)} />
        <Row label="Closed by" value={session.closedByActorName ?? "—"} />
        <Divider />
        <Typography sx={{ fontSize: 11, fontWeight: 700 }}>Sales summary</Typography>
        <Row label="Orders" value={String(summary.orderCount)} />
        <Row label="Sales total" value={formatMoney(summary.salesTotalMinor)} />
        <Row label={`${settings.taxLabel}`} value={formatMoney(summary.taxTotalMinor)} />
        <Divider />
        <Typography sx={{ fontSize: 11, fontWeight: 700 }}>Payments by method</Typography>
        {Object.entries(summary.paymentsByMethod).length === 0 ? <Typography sx={{ fontSize: 11 }}>None</Typography> : null}
        {Object.entries(summary.paymentsByMethod).map(([method, amount]) => (
          <Row key={method} label={PAYMENT_METHOD_LABEL[method as keyof typeof PAYMENT_METHOD_LABEL] ?? method} value={formatMoney(amount)} />
        ))}
        {Object.entries(summary.refundsByMethod).some(([, amount]) => amount > 0) ? (
          <>
            <Typography sx={{ fontSize: 11, fontWeight: 700, mt: 0.5 }}>Refunds by method</Typography>
            {Object.entries(summary.refundsByMethod)
              .filter(([, amount]) => amount > 0)
              .map(([method, amount]) => (
                <Row key={method} label={PAYMENT_METHOD_LABEL[method as keyof typeof PAYMENT_METHOD_LABEL] ?? method} value={`-${formatMoney(amount)}`} />
              ))}
          </>
        ) : null}
        <Divider />
        <Typography sx={{ fontSize: 11, fontWeight: 700 }}>Cash reconciliation</Typography>
        <Row label="Opening float" value={formatMoney(session.openingFloatMinor)} />
        <Row label="Cash collected" value={formatMoney(summary.paymentsByMethod.Cash ?? 0)} />
        <Row label="Cash refunds" value={`-${formatMoney(summary.cashRefundsMinor)}`} />
        <Row label="Cash expenses" value={`-${formatMoney(summary.cashExpensesMinor)}`} />
        <Row label="Package cash" value={formatMoney(summary.packageCashMinor)} />
        <Row label="Subscription cash" value={formatMoney(summary.subscriptionCashMinor)} />
        <Row label="Manual cash net" value={formatMoney(summary.manualCashNetMinor)} />
        <Divider />
        <Row label="Expected cash" value={formatMoney(session.expectedCashMinor ?? summary.expectedCashMinor)} strong />
        <Row label="Counted cash" value={formatMoney(session.countedCashMinor ?? summary.countedCashMinor)} strong />
        <Row label="Variance" value={formatMoney(session.varianceMinor ?? summary.varianceMinor)} strong />
        {session.notes ? <Typography sx={{ fontSize: 10 }}>Notes: {session.notes}</Typography> : null}
        <Divider />
        <Typography sx={{ fontSize: 10, textAlign: "center" }}>Generated {formatDateTime(new Date().toISOString())}</Typography>
      </Stack>
    </PrintShell>
  );
}
