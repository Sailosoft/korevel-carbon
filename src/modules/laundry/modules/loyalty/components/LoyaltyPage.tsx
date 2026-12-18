"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { laundryDb } from "../../../db/database";
import type { PrepaidPackage, SubscriptionPlan } from "../../../db/types";
import { formatDate, formatDateTime } from "../../../lib/format";
import { formatMoney, formatMoneyInput, parseMoneyToMinor } from "../../../lib/money";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { FormDialog } from "../../../shared/components/FormDialog";
import { PageHeader } from "../../../shared/components/PageHeader";
import { RequirePermission } from "../../../shared/components/RequirePermission";
import { SectionCard } from "../../../shared/components/SectionCard";
import { useUiStore } from "../../../stores/uiStore";
import { usePermission } from "../../auth/hooks/useAuth";
import {
  archivePrepaidPackage,
  billSubscription,
  savePrepaidPackage,
  saveSubscriptionPlan,
  setSubscriptionStatus,
} from "../services/loyaltyService";

type PackageForm = {
  id?: string;
  name: string;
  description: string;
  price: string;
  credit: string;
  bonus: string;
  validityDays: string;
  isActive: boolean;
};

type PlanForm = {
  id?: string;
  name: string;
  description: string;
  price: string;
  credit: string;
  interval: SubscriptionPlan["interval"];
  isActive: boolean;
};

export function LoyaltyPage() {
  const notify = useUiStore((state) => state.notify);
  const canManage = usePermission("loyalty.manage");
  const [tab, setTab] = useState<"points" | "packages" | "subscriptions">("points");
  const [packageForm, setPackageForm] = useState<PackageForm | null>(null);
  const [planForm, setPlanForm] = useState<PlanForm | null>(null);
  const [archiving, setArchiving] = useState<PrepaidPackage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const data = useLiveQuery(async () => {
    const [ledger, customers, packages, customerPackages, plans, subscriptions, billings] =
      await Promise.all([
        laundryDb.loyaltyTransactions.toArray(),
        laundryDb.customers.toArray(),
        laundryDb.prepaidPackages.toArray(),
        laundryDb.customerPackages.toArray(),
        laundryDb.subscriptionPlans.toArray(),
        laundryDb.customerSubscriptions.toArray(),
        laundryDb.subscriptionBillings.toArray(),
      ]);
    const customersById = new Map(customers.map((customer) => [customer.id, customer]));
    return {
      ledger: ledger.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      customersById,
      packages: packages.filter((pkg) => pkg.deletedAt === null),
      customerPackages: customerPackages.sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt)),
      plans: plans.filter((plan) => plan.deletedAt === null),
      subscriptions: subscriptions.filter((sub) => sub.deletedAt === null),
      billings: billings.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    };
  }, []);

  const handleSavePackage = async () => {
    if (!packageForm || saving) return;
    setSaving(true);
    setError(null);
    try {
      await savePrepaidPackage({
        id: packageForm.id,
        name: packageForm.name,
        description: packageForm.description,
        priceMinor: parseMoneyToMinor(packageForm.price, "Package price"),
        creditMinor: parseMoneyToMinor(packageForm.credit, "Package credit"),
        bonusMinor: parseMoneyToMinor(packageForm.bonus.trim() === "" ? "0" : packageForm.bonus, "Bonus credit"),
        validityDays: Number(packageForm.validityDays),
        isActive: packageForm.isActive,
      });
      notify(packageForm.id ? "Package updated." : "Package created.", "success");
      setPackageForm(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  const handleSavePlan = async () => {
    if (!planForm || saving) return;
    setSaving(true);
    setError(null);
    try {
      await saveSubscriptionPlan({
        id: planForm.id,
        name: planForm.name,
        description: planForm.description,
        priceMinor: parseMoneyToMinor(planForm.price, "Plan price"),
        creditMinor: parseMoneyToMinor(planForm.credit, "Plan credit"),
        interval: planForm.interval,
        isActive: planForm.isActive,
      });
      notify(planForm.id ? "Plan updated." : "Plan created.", "success");
      setPlanForm(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  const run = async (action: () => Promise<unknown>, message: string) => {
    try {
      await action();
      notify(message, "success");
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : String(cause), "error");
    }
  };

  return (
    <RequirePermission permission="loyalty.view">
      <Stack spacing={{ xs: 2, sm: 3 }}>
        <PageHeader
          title="Loyalty, Prepaid Packages & Subscriptions"
          subtitle="Points ledger, stored-value packages, recurring plans and billing history."
        />
        <Tabs value={tab} onChange={(_e, value) => setTab(value)}>
          <Tab value="points" label="Points ledger" />
          <Tab value="packages" label="Prepaid packages" />
          <Tab value="subscriptions" label="Subscriptions" />
        </Tabs>

        {tab === "points" ? (
          <SectionCard sx={{ p: 0, overflow: "hidden" }}>
            <TableContainer sx={{ maxHeight: 600 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>When</TableCell>
                    <TableCell>Customer</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell align="right">Points</TableCell>
                    <TableCell>Note</TableCell>
                    <TableCell>Actor</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(data?.ledger ?? []).map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell>{formatDateTime(entry.createdAt)}</TableCell>
                      <TableCell>{data?.customersById.get(entry.customerId)?.name ?? "Customer"}</TableCell>
                      <TableCell><Chip size="small" variant="outlined" label={entry.type} /></TableCell>
                      <TableCell align="right">{entry.points > 0 ? `+${entry.points}` : entry.points}</TableCell>
                      <TableCell>{entry.note}</TableCell>
                      <TableCell>{entry.actorName}</TableCell>
                    </TableRow>
                  ))}
                  {data && data.ledger.length === 0 ? (
                    <TableRow><TableCell colSpan={6}><Typography variant="body2" color="text.secondary">No loyalty transactions yet. Points are earned when an order is fulfilled.</Typography></TableCell></TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </TableContainer>
          </SectionCard>
        ) : null}

        {tab === "packages" ? (
          <>
            <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
              <Typography variant="h6">Package templates</Typography>
              {canManage ? (
                <Button size="small" variant="contained" startIcon={<AddIcon />} onClick={() => setPackageForm({ name: "", description: "", price: "0.00", credit: "0.00", bonus: "0.00", validityDays: "180", isActive: true })}>
                  Add package
                </Button>
              ) : null}
            </Stack>
            <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ flexWrap: "wrap" }}>
              {(data?.packages ?? []).map((pkg) => (
                <SectionCard key={pkg.id} sx={{ p: 2, flex: "1 1 280px" }}>
                  <Stack spacing={0.75}>
                    <Stack direction="row" spacing={1} sx={{ justifyContent: "space-between", alignItems: "center" }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{pkg.name}</Typography>
                      <Chip size="small" label={pkg.isActive ? "Active" : "Inactive"} variant="outlined" />
                    </Stack>
                    <Typography variant="body2" color="text.secondary">{pkg.description || "No description"}</Typography>
                    <Typography variant="body2">Pay {formatMoney(pkg.priceMinor)} → get {formatMoney(pkg.creditMinor + pkg.bonusMinor)} credit</Typography>
                    <Typography variant="caption" color="text.secondary">Valid {pkg.validityDays} days</Typography>
                    {canManage ? (
                      <Stack direction="row" spacing={0.5}>
                        <Button
                          size="small"
                          startIcon={<EditOutlinedIcon />}
                          onClick={() =>
                            setPackageForm({
                              id: pkg.id,
                              name: pkg.name,
                              description: pkg.description,
                              price: formatMoneyInput(pkg.priceMinor),
                              credit: formatMoneyInput(pkg.creditMinor),
                              bonus: formatMoneyInput(pkg.bonusMinor),
                              validityDays: String(pkg.validityDays),
                              isActive: pkg.isActive,
                            })
                          }
                        >
                          Edit
                        </Button>
                        <Button size="small" color="error" startIcon={<DeleteOutlineIcon />} onClick={() => setArchiving(pkg)}>Archive</Button>
                      </Stack>
                    ) : null}
                  </Stack>
                </SectionCard>
              ))}
            </Stack>
            <Typography variant="h6" sx={{ mt: 2 }}>Issued packages</Typography>
            <SectionCard sx={{ p: 0, overflow: "hidden" }}>
              <TableContainer sx={{ maxHeight: 400 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell>Customer</TableCell>
                      <TableCell>Package</TableCell>
                      <TableCell align="right">Remaining</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Expires</TableCell>
                      <TableCell align="right">Paid</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(data?.customerPackages ?? []).map((pkg) => (
                      <TableRow key={pkg.id}>
                        <TableCell>{data?.customersById.get(pkg.customerId)?.name ?? "Customer"}</TableCell>
                        <TableCell>{pkg.name}</TableCell>
                        <TableCell align="right">{formatMoney(pkg.remainingCreditMinor)} / {formatMoney(pkg.originalCreditMinor)}</TableCell>
                        <TableCell><Chip size="small" variant="outlined" label={pkg.status} /></TableCell>
                        <TableCell>{pkg.expiresAt ? formatDate(pkg.expiresAt) : "Never"}</TableCell>
                        <TableCell align="right">{formatMoney(pkg.paidAmountMinor)}</TableCell>
                      </TableRow>
                    ))}
                    {data && data.customerPackages.length === 0 ? (
                      <TableRow><TableCell colSpan={6}><Typography variant="body2" color="text.secondary">No packages issued. Issue one from a customer profile.</Typography></TableCell></TableRow>
                    ) : null}
                  </TableBody>
                </Table>
              </TableContainer>
            </SectionCard>
          </>
        ) : null}

        {tab === "subscriptions" ? (
          <>
            <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
              <Typography variant="h6">Subscription plans</Typography>
              {canManage ? (
                <Button size="small" variant="contained" startIcon={<AddIcon />} onClick={() => setPlanForm({ name: "", description: "", price: "0.00", credit: "0.00", interval: "Monthly", isActive: true })}>
                  Add plan
                </Button>
              ) : null}
            </Stack>
            <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ flexWrap: "wrap" }}>
              {(data?.plans ?? []).map((plan) => (
                <SectionCard key={plan.id} sx={{ p: 2, flex: "1 1 260px" }}>
                  <Stack spacing={0.75}>
                    <Stack direction="row" spacing={1} sx={{ justifyContent: "space-between" }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{plan.name}</Typography>
                      <Chip size="small" label={plan.isActive ? "Active" : "Inactive"} variant="outlined" />
                    </Stack>
                    <Typography variant="body2" color="text.secondary">{plan.description || "No description"}</Typography>
                    <Typography variant="body2">{formatMoney(plan.priceMinor)} / {plan.interval.toLowerCase()} → {formatMoney(plan.creditMinor)} credit</Typography>
                    {canManage ? (
                      <Button
                        size="small"
                        startIcon={<EditOutlinedIcon />}
                        onClick={() =>
                          setPlanForm({
                            id: plan.id,
                            name: plan.name,
                            description: plan.description,
                            price: formatMoneyInput(plan.priceMinor),
                            credit: formatMoneyInput(plan.creditMinor),
                            interval: plan.interval,
                            isActive: plan.isActive,
                          })
                        }
                      >
                        Edit
                      </Button>
                    ) : null}
                  </Stack>
                </SectionCard>
              ))}
            </Stack>
            <Typography variant="h6" sx={{ mt: 2 }}>Customer subscriptions</Typography>
            <SectionCard sx={{ p: 0, overflow: "hidden" }}>
              <TableContainer sx={{ maxHeight: 360 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell>Customer</TableCell>
                      <TableCell>Plan</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Next billing</TableCell>
                      <TableCell align="right">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(data?.subscriptions ?? []).map((sub) => {
                      const plan = data?.plans.find((candidate) => candidate.id === sub.planId);
                      return (
                        <TableRow key={sub.id}>
                          <TableCell>{data?.customersById.get(sub.customerId)?.name ?? "Customer"}</TableCell>
                          <TableCell>{plan?.name ?? "Plan"}</TableCell>
                          <TableCell><Chip size="small" variant="outlined" label={sub.status} /></TableCell>
                          <TableCell>{formatDate(sub.nextBillingAt)}</TableCell>
                          <TableCell align="right">
                            {canManage && sub.status === "Active" ? (
                              <>
                                <Button size="small" onClick={() => void run(() => billSubscription(sub.id, "Cash"), "Subscription billed (cash).")}>Bill cash</Button>
                                <Button size="small" onClick={() => void run(() => setSubscriptionStatus(sub.id, "Paused"), "Subscription paused.")}>Pause</Button>
                              </>
                            ) : null}
                            {canManage && sub.status === "Paused" ? (
                              <Button size="small" onClick={() => void run(() => setSubscriptionStatus(sub.id, "Active"), "Subscription resumed.")}>Resume</Button>
                            ) : null}
                            {canManage && sub.status !== "Cancelled" ? (
                              <Button size="small" color="error" onClick={() => void run(() => setSubscriptionStatus(sub.id, "Cancelled"), "Subscription cancelled.")}>Cancel</Button>
                            ) : null}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {data && data.subscriptions.length === 0 ? (
                      <TableRow><TableCell colSpan={5}><Typography variant="body2" color="text.secondary">No customer subscriptions. Create one from a customer profile.</Typography></TableCell></TableRow>
                    ) : null}
                  </TableBody>
                </Table>
              </TableContainer>
            </SectionCard>
            <Typography variant="h6" sx={{ mt: 2 }}>Billing history</Typography>
            <SectionCard sx={{ p: 0, overflow: "hidden" }}>
              <TableContainer sx={{ maxHeight: 300 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell>Billed</TableCell>
                      <TableCell>Customer</TableCell>
                      <TableCell>Period</TableCell>
                      <TableCell align="right">Amount</TableCell>
                      <TableCell>Status / method</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(data?.billings ?? []).slice(0, 50).map((billing) => (
                      <TableRow key={billing.id}>
                        <TableCell>{formatDateTime(billing.createdAt)}</TableCell>
                        <TableCell>{data?.customersById.get(billing.customerId)?.name ?? "Customer"}</TableCell>
                        <TableCell>{formatDate(billing.periodStart)} – {formatDate(billing.periodEnd)}</TableCell>
                        <TableCell align="right">{formatMoney(billing.amountMinor)}</TableCell>
                        <TableCell>{billing.status} · {billing.paidMethod ?? "—"}</TableCell>
                      </TableRow>
                    ))}
                    {data && data.billings.length === 0 ? (
                      <TableRow><TableCell colSpan={5}><Typography variant="body2" color="text.secondary">No subscription billings yet.</Typography></TableCell></TableRow>
                    ) : null}
                  </TableBody>
                </Table>
              </TableContainer>
            </SectionCard>
          </>
        ) : null}

        <FormDialog open={packageForm !== null} onClose={() => setPackageForm(null)} title={packageForm?.id ? "Edit package" : "Add package"} error={error} busy={saving} confirmLabel="Save package" onConfirm={handleSavePackage} maxWidth="sm">
          {packageForm ? (
            <Stack spacing={2}>
              <TextField label="Name" size="small" fullWidth value={packageForm.name} onChange={(e) => setPackageForm({ ...packageForm, name: e.target.value })} />
              <TextField label="Description" size="small" fullWidth value={packageForm.description} onChange={(e) => setPackageForm({ ...packageForm, description: e.target.value })} />
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField label="Price (PHP)" size="small" fullWidth value={packageForm.price} onChange={(e) => setPackageForm({ ...packageForm, price: e.target.value })} slotProps={{ htmlInput: { inputMode: "decimal" } }} />
                <TextField label="Credit (PHP)" size="small" fullWidth value={packageForm.credit} onChange={(e) => setPackageForm({ ...packageForm, credit: e.target.value })} slotProps={{ htmlInput: { inputMode: "decimal" } }} />
                <TextField label="Bonus credit (PHP)" size="small" fullWidth value={packageForm.bonus} onChange={(e) => setPackageForm({ ...packageForm, bonus: e.target.value })} slotProps={{ htmlInput: { inputMode: "decimal" } }} />
              </Stack>
              <TextField label="Validity days" size="small" fullWidth value={packageForm.validityDays} onChange={(e) => setPackageForm({ ...packageForm, validityDays: e.target.value })} slotProps={{ htmlInput: { inputMode: "numeric" } }} />
            </Stack>
          ) : null}
        </FormDialog>

        <FormDialog open={planForm !== null} onClose={() => setPlanForm(null)} title={planForm?.id ? "Edit plan" : "Add plan"} error={error} busy={saving} confirmLabel="Save plan" onConfirm={handleSavePlan} maxWidth="sm">
          {planForm ? (
            <Stack spacing={2}>
              <TextField label="Name" size="small" fullWidth value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} />
              <TextField label="Description" size="small" fullWidth value={planForm.description} onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })} />
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField label="Price (PHP)" size="small" fullWidth value={planForm.price} onChange={(e) => setPlanForm({ ...planForm, price: e.target.value })} slotProps={{ htmlInput: { inputMode: "decimal" } }} />
                <TextField label="Credit per period (PHP)" size="small" fullWidth value={planForm.credit} onChange={(e) => setPlanForm({ ...planForm, credit: e.target.value })} slotProps={{ htmlInput: { inputMode: "decimal" } }} />
              </Stack>
              <FormControl fullWidth size="small">
                <InputLabel id="plan-interval-label">Interval</InputLabel>
                <Select labelId="plan-interval-label" label="Interval" value={planForm.interval} onChange={(e) => setPlanForm({ ...planForm, interval: e.target.value as SubscriptionPlan["interval"] })}>
                  <MenuItem value="Weekly">Weekly</MenuItem>
                  <MenuItem value="Monthly">Monthly</MenuItem>
                  <MenuItem value="Quarterly">Quarterly</MenuItem>
                </Select>
              </FormControl>
            </Stack>
          ) : null}
        </FormDialog>

        <ConfirmDialog
          open={archiving !== null}
          onClose={() => setArchiving(null)}
          title="Archive package"
          description={`Archive ${archiving?.name ?? "this package"}? Already issued packages remain usable.`}
          confirmLabel="Archive"
          onConfirm={async () => {
            if (!archiving) return;
            await archivePrepaidPackage(archiving.id);
            notify("Package archived.", "success");
          }}
        />
      </Stack>
    </RequirePermission>
  );
}
