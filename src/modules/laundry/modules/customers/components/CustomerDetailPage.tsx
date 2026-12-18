"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useLiveQuery } from "dexie-react-hooks";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import FormControl from "@mui/material/FormControl";
import Grid from "@mui/material/Grid";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { laundryDb } from "../../../db/database";
import type { PaymentMethod } from "../../../db/types";
import { formatDate, formatDateTime } from "../../../lib/format";
import { formatMoney, formatMoneyInput, parseMoneyToMinor } from "../../../lib/money";
import { FormDialog } from "../../../shared/components/FormDialog";
import { PageHeader } from "../../../shared/components/PageHeader";
import { SectionCard } from "../../../shared/components/SectionCard";
import { StatCard } from "../../../shared/components/StatCard";
import { useUiStore } from "../../../stores/uiStore";
import { usePermission } from "../../auth/hooks/useAuth";
import { PAYMENT_METHOD_OPTIONS } from "../../payments/types";
import {
  adjustLoyaltyPoints,
  billSubscription,
  issueCustomerPackage,
  setSubscriptionStatus,
  subscribeCustomer,
} from "../../loyalty/services/loyaltyService";
import { computeCustomerSummaries } from "../services/customerStats";
import { CustomerDialog } from "./CustomerDialog";

type SimpleDialog = "points" | "package" | "subscribe" | null;

export function CustomerDetailPage({ customerId }: { customerId: string }) {
  const notify = useUiStore((state) => state.notify);
  const canManageLoyalty = usePermission("loyalty.manage");
  const [editOpen, setEditOpen] = useState(false);
  const [dialog, setDialog] = useState<SimpleDialog>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [points, setPoints] = useState("");
  const [pointsNote, setPointsNote] = useState("");
  const [packageId, setPackageId] = useState("");
  const [packageMethod, setPackageMethod] = useState<PaymentMethod>("Cash");
  const [packageAmount, setPackageAmount] = useState("");
  const [planId, setPlanId] = useState("");
  const [subNotes, setSubNotes] = useState("");

  const data = useLiveQuery(async () => {
    const customer = await laundryDb.customers.get(customerId);
    if (!customer || customer.deletedAt !== null) return null;
    const [contacts, addresses, orders, payments, refunds, packages, subscriptions, plans, templates, ledger] =
      await Promise.all([
        laundryDb.customerContacts.where("customerId").equals(customerId).toArray(),
        laundryDb.customerAddresses.where("customerId").equals(customerId).toArray(),
        laundryDb.orders.where("customerId").equals(customerId).toArray(),
        laundryDb.payments.toArray(),
        laundryDb.refunds.toArray(),
        laundryDb.customerPackages.where("customerId").equals(customerId).toArray(),
        laundryDb.customerSubscriptions.where("customerId").equals(customerId).toArray(),
        laundryDb.subscriptionPlans.toArray(),
        laundryDb.prepaidPackages.toArray(),
        laundryDb.loyaltyTransactions.where("customerId").equals(customerId).toArray(),
      ]);
    const orderIds = new Set(orders.map((order) => order.id));
    const customerPayments = payments.filter((payment) => orderIds.has(payment.orderId));
    const customerRefunds = refunds.filter((refund) => orderIds.has(refund.orderId));
    const summary = computeCustomerSummaries([customer], orders, customerPayments, customerRefunds).get(customer.id);
    return {
      customer,
      contacts,
      addresses,
      orders: orders
        .filter((order) => order.deletedAt === null)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      packages: packages.sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt)),
      subscriptions,
      plans: plans.filter((plan) => plan.deletedAt === null),
      templates: templates.filter((pkg) => pkg.deletedAt === null && pkg.isActive),
      ledger: ledger.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      summary,
    };
  }, [customerId]);

  if (data === undefined) {
    return <SectionCard><Typography variant="body2" color="text.secondary">Loading customer…</Typography></SectionCard>;
  }
  if (data === null) {
    return (
      <Stack spacing={2}>
        <PageHeader title="Customer not found" subtitle="This customer may have been deleted." />
        <Button component={Link} href={"/modules/laundry/customers" as Route} variant="contained" sx={{ alignSelf: "flex-start" }}>
          Back to customers
        </Button>
      </Stack>
    );
  }

  const { customer, contacts, addresses, orders, packages, subscriptions, plans, templates, ledger, summary } = data;

  const run = async (action: () => Promise<void>, success: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      notify(success, "success");
      setDialog(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack spacing={{ xs: 2, sm: 3 }}>
      <PageHeader
        title={customer.name}
        subtitle={`Customer since ${formatDate(customer.createdAt)}${customer.email ? ` · ${customer.email}` : ""}`}
        actions={
          <>
            <Button variant="outlined" onClick={() => setEditOpen(true)}>Edit profile</Button>
            <Button component={Link} href={"/modules/laundry/customers" as Route} color="inherit">Back</Button>
          </>
        }
      />
      {error ? <Alert severity="error">{error}</Alert> : null}
      <Grid container spacing={{ xs: 2, sm: 3 }}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard label="Lifetime value" value={formatMoney(summary?.lifetimeValue ?? 0)} hint="Net order value less refunds" accent="#0f766e" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard label="Outstanding balance" value={formatMoney(summary?.outstanding ?? 0)} hint="Unpaid active orders" accent="#b45309" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard label="Loyalty points" value={String(customer.loyaltyPoints ?? 0)} hint="Available to redeem" accent="#0369a1" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard label="Store credit" value={formatMoney(customer.creditBalance ?? 0)} hint="Prepaid credit balance" accent="#6d28d9" />
        </Grid>
      </Grid>

      <Grid container spacing={{ xs: 2, sm: 3 }}>
        <Grid size={{ xs: 12, md: 5 }}>
          <SectionCard sx={{ p: 2.5, height: "100%" }}>
            <Stack spacing={1.25}>
              <Typography variant="h6">Profile</Typography>
              <Typography variant="body2"><strong>Email:</strong> {customer.email || "—"}</Typography>
              <Typography variant="body2"><strong>Notes:</strong> {customer.notes || "—"}</Typography>
              <Typography variant="caption" color="text.secondary">Contacts</Typography>
              {contacts.length === 0 ? <Typography variant="body2" color="text.secondary">No contacts</Typography> : null}
              {contacts.map((contact) => (
                <Stack key={contact.id} direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <Typography variant="body2">{contact.contactNumber}</Typography>
                  {contact.isMain ? <Chip size="small" label="Main" /> : null}
                </Stack>
              ))}
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1 }}>Addresses</Typography>
              {addresses.length === 0 ? <Typography variant="body2" color="text.secondary">No addresses</Typography> : null}
              {addresses.map((address) => (
                <Box key={address.id}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{address.label}{address.isPrimary ? " · Primary" : ""}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {[address.line1, address.line2, address.city, address.region, address.postalCode].filter(Boolean).join(", ")}
                  </Typography>
                </Box>
              ))}
            </Stack>
          </SectionCard>
        </Grid>
        <Grid size={{ xs: 12, md: 7 }}>
          <SectionCard sx={{ p: 2.5, height: "100%" }}>
            <Stack spacing={1.5}>
              <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                <Typography variant="h6">Loyalty, packages &amp; subscriptions</Typography>
                <Stack direction="row" spacing={0.75} sx={{ flexWrap: "wrap", gap: 0.75 }}>
                  {canManageLoyalty ? (
                    <>
                      <Button size="small" variant="outlined" onClick={() => { setPoints(""); setPointsNote(""); setDialog("points"); }}>Adjust points</Button>
                      <Button size="small" variant="outlined" onClick={() => { const first = templates[0]; setPackageId(first?.id ?? ""); setPackageAmount(first ? formatMoneyInput(first.priceMinor) : "0"); setPackageMethod("Cash"); setDialog("package"); }}>Issue package</Button>
                      <Button size="small" variant="outlined" onClick={() => { setPlanId(plans[0]?.id ?? ""); setSubNotes(""); setDialog("subscribe"); }}>New subscription</Button>
                    </>
                  ) : null}
                </Stack>
              </Stack>
              <Typography variant="caption" color="text.secondary">Active / recent packages</Typography>
              {packages.length === 0 ? <Typography variant="body2" color="text.secondary">No prepaid packages issued.</Typography> : null}
              {packages.slice(0, 5).map((pkg) => (
                <Stack key={pkg.id} direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ justifyContent: "space-between" }}>
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{pkg.name}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {formatMoney(pkg.remainingCreditMinor)} / {formatMoney(pkg.originalCreditMinor)} · expires {pkg.expiresAt ? formatDate(pkg.expiresAt) : "never"}
                    </Typography>
                  </Box>
                  <Chip size="small" label={pkg.status} variant="outlined" />
                </Stack>
              ))}
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1 }}>Subscriptions</Typography>
              {subscriptions.length === 0 ? <Typography variant="body2" color="text.secondary">No subscriptions.</Typography> : null}
              {subscriptions.map((sub) => {
                const plan = plans.find((candidate) => candidate.id === sub.planId);
                return (
                  <Stack key={sub.id} direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ justifyContent: "space-between", alignItems: { xs: "flex-start", sm: "center" } }}>
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{plan?.name ?? "Subscription"} · {sub.status}</Typography>
                      <Typography variant="caption" color="text.secondary">Next billing {formatDate(sub.nextBillingAt)}</Typography>
                    </Box>
                    {canManageLoyalty ? (
                      <Stack direction="row" spacing={0.5}>
                        {sub.status === "Active" ? (
                          <>
                            <Button size="small" disabled={busy} onClick={() => void run(() => billSubscription(sub.id, "Cash").then(() => undefined), "Subscription billed.")}>Bill cash</Button>
                            <Button size="small" onClick={() => void run(() => setSubscriptionStatus(sub.id, "Paused").then(() => undefined), "Subscription paused.")}>Pause</Button>
                          </>
                        ) : null}
                        {sub.status === "Paused" ? (
                          <Button size="small" onClick={() => void run(() => setSubscriptionStatus(sub.id, "Active").then(() => undefined), "Subscription resumed.")}>Resume</Button>
                        ) : null}
                        <Button size="small" color="error" onClick={() => void run(() => setSubscriptionStatus(sub.id, "Cancelled").then(() => undefined), "Subscription cancelled.")}>Cancel</Button>
                      </Stack>
                    ) : null}
                  </Stack>
                );
              })}
            </Stack>
          </SectionCard>
        </Grid>
      </Grid>

      <SectionCard sx={{ p: 0, overflow: "hidden" }}>
        <Stack direction="row" sx={{ p: 2, justifyContent: "space-between", alignItems: "center" }}>
          <Typography variant="h6">Order history ({orders.length})</Typography>
        </Stack>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Order</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Total</TableCell>
                <TableCell>Created</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {orders.map((order) => (
                <TableRow key={order.id}>
                  <TableCell>
                    <Link href={`/modules/laundry/orders/${order.id}` as Route}>{order.orderNumber}</Link>
                  </TableCell>
                  <TableCell>{order.status}</TableCell>
                  <TableCell align="right">{formatMoney(order.total)}</TableCell>
                  <TableCell>{formatDateTime(order.createdAt)}</TableCell>
                </TableRow>
              ))}
              {orders.length === 0 ? (
                <TableRow><TableCell colSpan={4}><Typography variant="body2" color="text.secondary">No orders yet.</Typography></TableCell></TableRow>
              ) : null}
            </TableBody>
          </Table>
        </TableContainer>
      </SectionCard>

      <SectionCard sx={{ p: 0, overflow: "hidden" }}>
        <Stack sx={{ p: 2 }}>
          <Typography variant="h6">Loyalty ledger</Typography>
        </Stack>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>When</TableCell>
                <TableCell>Type</TableCell>
                <TableCell align="right">Points</TableCell>
                <TableCell>Note</TableCell>
                <TableCell>Actor</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {ledger.slice(0, 30).map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell>{formatDateTime(entry.createdAt)}</TableCell>
                  <TableCell>{entry.type}</TableCell>
                  <TableCell align="right">{entry.points > 0 ? `+${entry.points}` : entry.points}</TableCell>
                  <TableCell>{entry.note}</TableCell>
                  <TableCell>{entry.actorName}</TableCell>
                </TableRow>
              ))}
              {ledger.length === 0 ? (
                <TableRow><TableCell colSpan={5}><Typography variant="body2" color="text.secondary">No loyalty activity yet.</Typography></TableCell></TableRow>
              ) : null}
            </TableBody>
          </Table>
        </TableContainer>
      </SectionCard>

      <CustomerDialog open={editOpen} customer={customer} contacts={contacts} addresses={addresses} onClose={() => setEditOpen(false)} />

      <FormDialog
        open={dialog === "points"}
        onClose={() => setDialog(null)}
        title="Adjust loyalty points"
        error={error}
        busy={busy}
        confirmLabel="Apply adjustment"
        onConfirm={() =>
          run(
            () => adjustLoyaltyPoints(customer.id, Number(points), pointsNote),
            "Loyalty points adjusted.",
          )
        }
        maxWidth="xs"
      >
        <TextField label="Points (use minus to deduct)" size="small" fullWidth value={points} onChange={(e) => setPoints(e.target.value)} slotProps={{ htmlInput: { inputMode: "numeric" } }} />
        <TextField label="Reason" size="small" fullWidth value={pointsNote} onChange={(e) => setPointsNote(e.target.value)} />
      </FormDialog>

      <FormDialog
        open={dialog === "package"}
        onClose={() => setDialog(null)}
        title="Issue prepaid package"
        error={error}
        busy={busy}
        confirmLabel="Issue package"
        onConfirm={() =>
          run(
            () =>
              issueCustomerPackage({
                customerId: customer.id,
                packageId,
                paidMethod: packageAmount.trim() === "" || Number(packageAmount) === 0 ? null : packageMethod,
                paidAmountMinor: parseMoneyToMinor(packageAmount.trim() === "" ? "0" : packageAmount, "Paid amount"),
              }).then(() => undefined),
            "Package issued.",
          )
        }
        maxWidth="xs"
      >
        <FormControl fullWidth size="small">
          <InputLabel id="detail-package-label">Package</InputLabel>
          <Select
            labelId="detail-package-label"
            label="Package"
            value={packageId}
            onChange={(event) => {
              const id = String(event.target.value);
              setPackageId(id);
              const template = templates.find((candidate) => candidate.id === id);
              if (template) setPackageAmount(formatMoneyInput(template.priceMinor));
            }}
          >
            {templates.map((template) => (
              <MenuItem key={template.id} value={template.id}>
                {template.name} — {formatMoney(template.creditMinor + template.bonusMinor)} credit
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl fullWidth size="small">
          <InputLabel id="detail-package-method-label">Payment method</InputLabel>
          <Select labelId="detail-package-method-label" label="Payment method" value={packageMethod} onChange={(e) => setPackageMethod(e.target.value as PaymentMethod)}>
            {PAYMENT_METHOD_OPTIONS.filter((option) => option.value !== "Loyalty" && option.value !== "StoreCredit").map((option) => (
              <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
            ))}
          </Select>
        </FormControl>
        <TextField label="Amount collected (PHP)" size="small" fullWidth value={packageAmount} onChange={(e) => setPackageAmount(e.target.value)} helperText="Use 0 for a promotional package." />
      </FormDialog>

      <FormDialog
        open={dialog === "subscribe"}
        onClose={() => setDialog(null)}
        title="New subscription"
        error={error}
        busy={busy}
        confirmLabel="Subscribe"
        onConfirm={() =>
          run(
            () => subscribeCustomer({ customerId: customer.id, planId, notes: subNotes }).then(() => undefined),
            "Subscription created.",
          )
        }
        maxWidth="xs"
      >
        <FormControl fullWidth size="small">
          <InputLabel id="detail-plan-label">Plan</InputLabel>
          <Select labelId="detail-plan-label" label="Plan" value={planId} onChange={(e) => setPlanId(String(e.target.value))}>
            {plans.filter((plan) => plan.isActive).map((plan) => (
              <MenuItem key={plan.id} value={plan.id}>
                {plan.name} — {formatMoney(plan.priceMinor)} / {plan.interval.toLowerCase()}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <TextField label="Notes" size="small" fullWidth value={subNotes} onChange={(e) => setSubNotes(e.target.value)} />
      </FormDialog>
    </Stack>
  );
}
