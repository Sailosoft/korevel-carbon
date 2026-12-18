"use client";

import { useState } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import Grid from "@mui/material/Grid";
import InputLabel from "@mui/material/InputLabel";
import ListItemText from "@mui/material/ListItemText";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import type { Discount, DiscountScope, DiscountType } from "../../../db/types";
import { formatMoneyInput, parseMoneyToMinor } from "../../../lib/money";
import {
  assertDateRange,
  normalizeDateInput,
  toDateInput,
} from "../../../lib/validation";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { useItems, useServices } from "../../catalog/hooks/useCatalog";
import { saveDiscount } from "../services/discountService";
import {
  DISCOUNT_SCOPE_OPTIONS,
  DISCOUNT_TYPE_OPTIONS,
  type DiscountTargets,
} from "../types";

type FormState = {
  code: string;
  name: string;
  type: DiscountType;
  amount: string;
  percentage: string;
  appliesTo: DiscountScope;
  validFrom: string;
  validTo: string;
  usageLimit: string;
  isActive: boolean;
  isAutomatic: boolean;
  stackable: boolean;
  priority: string;
  serviceIds: string[];
  itemIds: string[];
};

function defaultDates(): { from: string; to: string } {
  const from = new Date();
  const to = new Date();
  to.setDate(to.getDate() + 30);
  return { from: toDateInput(from.toISOString()), to: toDateInput(to.toISOString()) };
}

function buildForm(discount: Discount | null, targets: DiscountTargets): FormState {
  if (discount) {
    return {
      code: discount.code,
      name: discount.name,
      type: discount.type,
      amount: discount.amount === null ? "" : formatMoneyInput(discount.amount),
      percentage: discount.percentage === null ? "" : String(discount.percentage),
      appliesTo: discount.appliesTo,
      validFrom: toDateInput(discount.validFrom),
      validTo: toDateInput(discount.validTo),
      usageLimit: discount.usageLimit === null ? "" : String(discount.usageLimit),
      isActive: discount.isActive,
      isAutomatic: discount.isAutomatic ?? false,
      stackable: discount.stackable ?? true,
      priority: String(discount.priority ?? 100),
      serviceIds: targets.serviceIds,
      itemIds: targets.itemIds,
    };
  }
  const dates = defaultDates();
  return {
    code: "",
    name: "",
    type: "Percentage",
    amount: "",
    percentage: "10",
    appliesTo: "Order",
    validFrom: dates.from,
    validTo: dates.to,
    usageLimit: "",
    isActive: true,
    isAutomatic: false,
    stackable: true,
    priority: "100",
    serviceIds: [],
    itemIds: [],
  };
}

type DiscountDialogProps = {
  open: boolean;
  discount: Discount | null;
  targets: DiscountTargets;
  onClose: () => void;
};

export function DiscountDialog({ open, discount, targets, onClose }: DiscountDialogProps) {
  const notify = useUiStore((state) => state.notify);
  const services = useServices();
  const items = useItems();
  const [form, setForm] = useState<FormState>(() => buildForm(discount, targets));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const discountId = discount?.id ?? null;
  const [previous, setPrevious] = useState({ open, discountId });
  if (previous.open !== open || previous.discountId !== discountId) {
    setPrevious({ open, discountId });
    if (open) {
      setForm(buildForm(discount, targets));
      setError(null);
    }
  }

  const serviceLabels = new Map((services ?? []).map((service) => [service.id, service.name]));
  const itemLabels = new Map((items ?? []).map((item) => [item.id, item.name]));

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const validFrom = normalizeDateInput(form.validFrom);
      const validTo = normalizeDateInput(form.validTo);
      assertDateRange(validFrom, validTo);

      const amountMinor =
        form.type === "FixedAmount" ? parseMoneyToMinor(form.amount, "Discount amount") : null;
      const percentage = form.type === "Percentage" ? Number(form.percentage) : null;
      if (form.type === "Percentage" && !Number.isFinite(percentage)) {
        throw new Error("Enter a percentage between 0 and 100.");
      }

      const usageLimit =
        form.usageLimit.trim() === "" ? null : Number(form.usageLimit);
      if (
        usageLimit !== null &&
        (!Number.isInteger(usageLimit) || usageLimit <= 0)
      ) {
        throw new Error("Usage limit must be a positive whole number.");
      }

      const saved = await saveDiscount({
        id: discount?.id,
        code: form.code,
        name: form.name,
        type: form.type,
        amountMinor,
        percentage,
        appliesTo: form.appliesTo,
        validFrom,
        validTo,
        usageLimit,
        isActive: form.isActive,
        isAutomatic: form.isAutomatic,
        stackable: form.stackable,
        priority: Number(form.priority) || 100,
        serviceIds: form.appliesTo === "Service" ? form.serviceIds : [],
        itemIds: form.appliesTo === "Item" ? form.itemIds : [],
      });
      notify(discount ? `${saved.code} updated.` : `${saved.code} created.`, "success");
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={discount ? "Edit discount" : "Create discount"}
      error={error}
      busy={saving}
      maxWidth="md"
      actions={
        <>
          <Button onClick={onClose} color="inherit" disabled={saving}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? "Saving…" : discount ? "Save changes" : "Create discount"}
          </Button>
        </>
      }
    >
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="Code"
            size="small"
            fullWidth
            required
            autoFocus
            value={form.code}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, code: event.target.value.toUpperCase() }))
            }
            helperText="Unique, stored upper-case."
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 8 }}>
          <TextField
            label="Name"
            size="small"
            fullWidth
            required
            value={form.name}
            onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <FormControl fullWidth size="small">
            <InputLabel id="discount-type-label">Type</InputLabel>
            <Select
              labelId="discount-type-label"
              label="Type"
              value={form.type}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, type: event.target.value as DiscountType }))
              }
            >
              {DISCOUNT_TYPE_OPTIONS.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          {form.type === "Percentage" ? (
            <TextField
              label="Percentage"
              size="small"
              fullWidth
              required
              value={form.percentage}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, percentage: event.target.value }))
              }
              helperText="0–100"
              slotProps={{ htmlInput: { inputMode: "decimal" } }}
            />
          ) : (
            <TextField
              label="Amount (PHP)"
              size="small"
              fullWidth
              required
              value={form.amount}
              onChange={(event) => setForm((prev) => ({ ...prev, amount: event.target.value }))}
              slotProps={{ htmlInput: { inputMode: "decimal" } }}
            />
          )}
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <FormControl fullWidth size="small">
            <InputLabel id="discount-scope-label">Applies to</InputLabel>
            <Select
              labelId="discount-scope-label"
              label="Applies to"
              value={form.appliesTo}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  appliesTo: event.target.value as DiscountScope,
                  serviceIds: [],
                  itemIds: [],
                }))
              }
            >
              {DISCOUNT_SCOPE_OPTIONS.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            label="Valid from"
            type="date"
            size="small"
            fullWidth
            required
            value={form.validFrom}
            onChange={(event) => setForm((prev) => ({ ...prev, validFrom: event.target.value }))}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            label="Valid to"
            type="date"
            size="small"
            fullWidth
            required
            value={form.validTo}
            onChange={(event) => setForm((prev) => ({ ...prev, validTo: event.target.value }))}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="Usage limit"
            size="small"
            fullWidth
            value={form.usageLimit}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, usageLimit: event.target.value }))
            }
            helperText="Blank means unlimited."
            slotProps={{ htmlInput: { inputMode: "numeric" } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <FormControlLabel
            control={
              <Switch
                checked={form.isActive}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, isActive: event.target.checked }))
                }
              />
            }
            label="Active"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <FormControlLabel
            control={
              <Switch
                checked={form.isAutomatic}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, isAutomatic: event.target.checked }))
                }
              />
            }
            label="Automatic promotion"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <FormControlLabel
            control={
              <Switch
                checked={form.stackable}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, stackable: event.target.checked }))
                }
              />
            }
            label="Stackable with other discounts"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="Priority (lower applies first)"
            size="small"
            fullWidth
            value={form.priority}
            onChange={(event) => setForm((prev) => ({ ...prev, priority: event.target.value }))}
            slotProps={{ htmlInput: { inputMode: "numeric" } }}
          />
        </Grid>
        {form.appliesTo === "Service" ? (
          <Grid size={{ xs: 12 }}>
            <FormControl fullWidth size="small">
              <InputLabel id="discount-services-label">Target services</InputLabel>
              <Select
                labelId="discount-services-label"
                label="Target services"
                multiple
                value={form.serviceIds}
                onChange={(event) => {
                  const value = event.target.value;
                  setForm((prev) => ({
                    ...prev,
                    serviceIds: typeof value === "string" ? value.split(",") : value,
                  }));
                }}
                renderValue={(selected) =>
                  selected.length === 0
                    ? "Select services"
                    : selected.length <= 2
                      ? selected.map((id) => serviceLabels.get(id) ?? id).join(", ")
                      : `${selected.length} services selected`
                }
              >
                {(services ?? []).map((service) => (
                  <MenuItem key={service.id} value={service.id}>
                    <Checkbox checked={form.serviceIds.includes(service.id)} />
                    <ListItemText primary={service.name} />
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
        ) : null}
        {form.appliesTo === "Item" ? (
          <Grid size={{ xs: 12 }}>
            <FormControl fullWidth size="small">
              <InputLabel id="discount-items-label">Target items</InputLabel>
              <Select
                labelId="discount-items-label"
                label="Target items"
                multiple
                value={form.itemIds}
                onChange={(event) => {
                  const value = event.target.value;
                  setForm((prev) => ({
                    ...prev,
                    itemIds: typeof value === "string" ? value.split(",") : value,
                  }));
                }}
                renderValue={(selected) =>
                  selected.length === 0
                    ? "Select items"
                    : selected.length <= 2
                      ? selected.map((id) => itemLabels.get(id) ?? id).join(", ")
                      : `${selected.length} items selected`
                }
              >
                {(items ?? []).map((item) => (
                  <MenuItem key={item.id} value={item.id}>
                    <Checkbox checked={form.itemIds.includes(item.id)} />
                    <ListItemText primary={item.name} />
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
        ) : null}
      </Grid>
      {form.appliesTo === "OrderLine" ? (
        <Alert severity="info">
          Line-scoped discounts are applied to a chosen order line in the order builder.
        </Alert>
      ) : null}
    </FormDialog>
  );
}
