"use client";

import { useState } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import Grid from "@mui/material/Grid";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { AppSettings } from "../../../db/types";
import { formatMoneyInput, parseMoneyToMinor } from "../../../lib/money";
import { PageHeader } from "../../../shared/components/PageHeader";
import { RequirePermission } from "../../../shared/components/RequirePermission";
import { SectionCard } from "../../../shared/components/SectionCard";
import { useUiStore } from "../../../stores/uiStore";
import { usePermission } from "../../auth/hooks/useAuth";
import { useSettings } from "../hooks/useSettings";
import { saveSettings } from "../services/settingsService";

function SettingsForm({ settings }: { settings: AppSettings }) {
  const notify = useUiStore((state) => state.notify);
  const canManage = usePermission("settings.manage");
  const [form, setForm] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loyaltyEarn, setLoyaltyEarn] = useState(formatMoneyInput(settings.loyalty.earnMinorPerPoint));
  const [loyaltyValue, setLoyaltyValue] = useState(formatMoneyInput(settings.loyalty.pointValueMinor));

  const patch = (changes: Partial<AppSettings>) => setForm((prev) => ({ ...prev, ...changes }));

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const earnMinor = parseMoneyToMinor(loyaltyEarn, "Loyalty spend per point");
      const valueMinor = parseMoneyToMinor(loyaltyValue, "Loyalty point value");
      await saveSettings({
        ...form,
        defaultTaxRate: Number(form.defaultTaxRate) || 0,
        orderNumber: {
          ...form.orderNumber,
          padding: Number(form.orderNumber.padding) || 4,
        },
        loyalty: { ...form.loyalty, earnMinorPerPoint: earnMinor, pointValueMinor: valueMinor },
      });
      notify("Settings saved.", "success");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack spacing={2}>
      {error ? <Alert severity="error">{error}</Alert> : null}
      {!canManage ? (
        <Alert severity="info">You can view settings, but another role is required to change them.</Alert>
      ) : null}
      <div id="settings-store" />
      <SectionCard sx={{ p: 2.5 }}>
        <Stack spacing={2}>
          <Typography variant="h6">Store profile</Typography>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Store name" size="small" fullWidth disabled={!canManage} value={form.storeName} onChange={(e) => patch({ storeName: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Phone" size="small" fullWidth disabled={!canManage} value={form.phone} onChange={(e) => patch({ phone: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Address line 1" size="small" fullWidth disabled={!canManage} value={form.addressLine1} onChange={(e) => patch({ addressLine1: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Address line 2" size="small" fullWidth disabled={!canManage} value={form.addressLine2} onChange={(e) => patch({ addressLine2: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField label="City" size="small" fullWidth disabled={!canManage} value={form.city} onChange={(e) => patch({ city: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField label="Region" size="small" fullWidth disabled={!canManage} value={form.region} onChange={(e) => patch({ region: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField label="Postal code" size="small" fullWidth disabled={!canManage} value={form.postalCode} onChange={(e) => patch({ postalCode: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Email" size="small" fullWidth disabled={!canManage} value={form.email} onChange={(e) => patch({ email: e.target.value })} />
            </Grid>
          </Grid>
        </Stack>
      </SectionCard>

      <SectionCard sx={{ p: 2.5 }}>
        <Stack spacing={2}>
          <Typography variant="h6">Tax</Typography>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField label="Tax label" size="small" fullWidth disabled={!canManage} value={form.taxLabel} onChange={(e) => patch({ taxLabel: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField label="Tax ID / TIN" size="small" fullWidth disabled={!canManage} value={form.taxId} onChange={(e) => patch({ taxId: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField label="Default tax rate (%)" size="small" fullWidth disabled={!canManage} value={form.defaultTaxRate} onChange={(e) => patch({ defaultTaxRate: Number(e.target.value) })} slotProps={{ htmlInput: { inputMode: "decimal" } }} />
            </Grid>
          </Grid>
          <Typography variant="caption" color="text.secondary">
            Tax is exclusive: added to the discounted line net. Existing lines keep their snapshotted rate.
          </Typography>
        </Stack>
      </SectionCard>

      <SectionCard sx={{ p: 2.5 }}>
        <Stack spacing={2}>
          <Typography variant="h6">Order numbering</Typography>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField label="Order prefix" size="small" fullWidth disabled={!canManage} value={form.orderNumber.prefix} onChange={(e) => patch({ orderNumber: { ...form.orderNumber, prefix: e.target.value } })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <FormControl fullWidth size="small">
                <InputLabel id="date-format-label">Date token</InputLabel>
                <Select labelId="date-format-label" label="Date token" disabled={!canManage} value={form.orderNumber.dateFormat} onChange={(e) => patch({ orderNumber: { ...form.orderNumber, dateFormat: e.target.value as AppSettings["orderNumber"]["dateFormat"] } })}>
                  <MenuItem value="YYYYMMDD">YYYYMMDD</MenuItem>
                  <MenuItem value="YYYYMM">YYYYMM</MenuItem>
                  <MenuItem value="YYYY">YYYY</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <FormControl fullWidth size="small">
                <InputLabel id="reset-label">Sequence reset</InputLabel>
                <Select labelId="reset-label" label="Sequence reset" disabled={!canManage} value={form.orderNumber.reset} onChange={(e) => patch({ orderNumber: { ...form.orderNumber, reset: e.target.value as AppSettings["orderNumber"]["reset"] } })}>
                  <MenuItem value="Daily">Daily</MenuItem>
                  <MenuItem value="Monthly">Monthly</MenuItem>
                  <MenuItem value="Yearly">Yearly</MenuItem>
                  <MenuItem value="Never">Never</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField label="Sequence padding" size="small" fullWidth disabled={!canManage} value={form.orderNumber.padding} onChange={(e) => patch({ orderNumber: { ...form.orderNumber, padding: Number(e.target.value) } })} slotProps={{ htmlInput: { inputMode: "numeric" } }} />
            </Grid>
            <Grid size={{ xs: 12, sm: 8 }}>
              <FormControlLabel control={<Switch disabled={!canManage} checked={form.orderNumber.includeDate} onChange={(e) => patch({ orderNumber: { ...form.orderNumber, includeDate: e.target.checked } })} />} label="Include date token in order numbers" />
            </Grid>
          </Grid>
          <Typography variant="caption" color="text.secondary">
            Changing the prefix affects new orders only. Existing order numbers are never renumbered.
          </Typography>
        </Stack>
      </SectionCard>

      <SectionCard sx={{ p: 2.5 }}>
        <Stack spacing={2}>
          <Typography variant="h6">Receipts, slips &amp; invoices</Typography>
          <TextField label="Receipt footer" size="small" fullWidth disabled={!canManage} multiline minRows={2} value={form.receiptFooter} onChange={(e) => patch({ receiptFooter: e.target.value })} />
          <TextField label="Order slip footer" size="small" fullWidth disabled={!canManage} multiline minRows={2} value={form.slipFooter} onChange={(e) => patch({ slipFooter: e.target.value })} />
          <TextField label="Invoice footer" size="small" fullWidth disabled={!canManage} multiline minRows={2} value={form.invoiceFooter} onChange={(e) => patch({ invoiceFooter: e.target.value })} />
        </Stack>
      </SectionCard>

      <SectionCard sx={{ p: 2.5 }}>
        <Stack spacing={2}>
          <Typography variant="h6">Loyalty</Typography>
          <FormControlLabel control={<Switch disabled={!canManage} checked={form.loyalty.enabled} onChange={(e) => patch({ loyalty: { ...form.loyalty, enabled: e.target.checked } })} />} label="Enable loyalty points" />
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField label="Spend per point (PHP)" size="small" fullWidth disabled={!canManage} value={loyaltyEarn} onChange={(e) => setLoyaltyEarn(e.target.value)} helperText="Net spend required to earn 1 point" />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField label="Point value (PHP)" size="small" fullWidth disabled={!canManage} value={loyaltyValue} onChange={(e) => setLoyaltyValue(e.target.value)} helperText="Credit per point at redemption" />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField label="Minimum redeem points" size="small" fullWidth disabled={!canManage} value={form.loyalty.minRedeemPoints} onChange={(e) => patch({ loyalty: { ...form.loyalty, minRedeemPoints: Number(e.target.value) } })} slotProps={{ htmlInput: { inputMode: "numeric" } }} />
            </Grid>
          </Grid>
        </Stack>
      </SectionCard>

      <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
        <Button variant="contained" onClick={handleSave} disabled={!canManage || saving}>
          {saving ? "Saving…" : "Save settings"}
        </Button>
      </Stack>
    </Stack>
  );
}

export function SettingsPage() {
  const settings = useSettings();
  return (
    <RequirePermission permission="settings.view">
      <Stack spacing={{ xs: 2, sm: 3 }}>
        <PageHeader
          title="Settings"
          subtitle="Store identity, tax rules, numbering, receipt footers and loyalty configuration."
        />
        {settings ? <SettingsForm key={settings.updatedAt} settings={settings} /> : null}
      </Stack>
    </RequirePermission>
  );
}
