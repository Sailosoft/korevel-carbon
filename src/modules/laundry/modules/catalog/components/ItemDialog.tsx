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
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import type { Item, ItemUnit } from "../../../db/types";
import { formatMoneyInput, parseMoneyToMinor } from "../../../lib/money";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { saveItem } from "../services/itemService";
import { ITEM_UNIT_OPTIONS } from "../types";
import { useCategories, useSuppliers } from "../hooks/useCatalog";

type FormState = {
  sku: string;
  name: string;
  description: string;
  unit: ItemUnit;
  price: string;
  cost: string;
  categoryId: string;
  defaultSupplierId: string;
  initialStock: string;
  reorderLevel: string;
  isActive: boolean;
};

function buildForm(item: Item | null): FormState {
  if (item) {
    return {
      sku: item.sku ?? "",
      name: item.name,
      description: item.description,
      unit: item.unit,
      price: formatMoneyInput(item.value),
      cost: formatMoneyInput(item.cost ?? 0),
      categoryId: item.categoryId ?? "",
      defaultSupplierId: item.defaultSupplierId ?? "",
      initialStock: "",
      reorderLevel: item.reorderLevel === null ? "" : String(item.reorderLevel),
      isActive: item.isActive,
    };
  }
  return {
    sku: "",
    name: "",
    description: "",
    unit: "pcs",
    price: "0.00",
    cost: "0.00",
    categoryId: "",
    defaultSupplierId: "",
    initialStock: "0",
    reorderLevel: "",
    isActive: true,
  };
}

function parseQuantity(value: string, label: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`${label} must be zero or greater.`);
  }
  return parsed;
}

type ItemDialogProps = {
  open: boolean;
  item: Item | null;
  onClose: () => void;
};

export function ItemDialog({ open, item, onClose }: ItemDialogProps) {
  const notify = useUiStore((state) => state.notify);
  const categories = useCategories();
  const suppliers = useSuppliers();
  const [form, setForm] = useState<FormState>(() => buildForm(item));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const itemId = item?.id ?? null;
  const [previous, setPrevious] = useState({ open, itemId });
  if (previous.open !== open || previous.itemId !== itemId) {
    setPrevious({ open, itemId });
    if (open) {
      setForm(buildForm(item));
      setError(null);
    }
  }

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const priceMinor = parseMoneyToMinor(form.price, "Item price");
      const costMinor = parseMoneyToMinor(form.cost.trim() === "" ? "0.00" : form.cost, "Item cost");
      const initialStock = parseQuantity(form.initialStock, "Initial stock") ?? 0;
      const reorderLevel = parseQuantity(form.reorderLevel, "Reorder level");

      const saved = await saveItem({
        id: item?.id,
        sku: form.sku,
        name: form.name,
        description: form.description,
        unit: form.unit,
        valueMinor: priceMinor,
        costMinor,
        categoryId: form.categoryId === "" ? null : form.categoryId,
        defaultSupplierId: form.defaultSupplierId === "" ? null : form.defaultSupplierId,
        initialStock,
        reorderLevel,
        isActive: form.isActive,
      });
      notify(item ? `${saved.name} updated.` : `${saved.name} added.`, "success");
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
      title={item ? "Edit item" : "Add item"}
      error={error}
      busy={saving}
      actions={
        <>
          <Button onClick={onClose} color="inherit" disabled={saving}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? "Saving…" : item ? "Save changes" : "Create item"}
          </Button>
        </>
      }
    >
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="SKU"
            size="small"
            fullWidth
            value={form.sku}
            onChange={(event) => setForm((prev) => ({ ...prev, sku: event.target.value }))}
            helperText="Optional, unique when set."
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 8 }}>
          <TextField
            label="Item name"
            size="small"
            fullWidth
            required
            autoFocus
            value={form.name}
            onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <FormControl fullWidth size="small" required>
            <InputLabel id="item-dialog-unit-label">Unit</InputLabel>
            <Select
              labelId="item-dialog-unit-label"
              label="Unit"
              value={form.unit}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, unit: event.target.value as ItemUnit }))
              }
            >
              {ITEM_UNIT_OPTIONS.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="Sell price (PHP)"
            size="small"
            fullWidth
            required
            value={form.price}
            onChange={(event) => setForm((prev) => ({ ...prev, price: event.target.value }))}
            slotProps={{ htmlInput: { inputMode: "decimal" } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="Unit cost (PHP)"
            size="small"
            fullWidth
            value={form.cost}
            onChange={(event) => setForm((prev) => ({ ...prev, cost: event.target.value }))}
            helperText="Used for COGS / margin reports"
            slotProps={{ htmlInput: { inputMode: "decimal" } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <FormControl fullWidth size="small">
            <InputLabel id="item-category-label">Category</InputLabel>
            <Select
              labelId="item-category-label"
              label="Category"
              value={form.categoryId}
              onChange={(event) => setForm((prev) => ({ ...prev, categoryId: String(event.target.value) }))}
            >
              <MenuItem value="">Uncategorized</MenuItem>
              {(categories ?? [])
                .filter((category) => category.kind === "Item" || category.kind === "Both")
                .map((category) => (
                  <MenuItem key={category.id} value={category.id}>{category.name}</MenuItem>
                ))}
            </Select>
          </FormControl>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <FormControl fullWidth size="small">
            <InputLabel id="item-supplier-label">Default supplier</InputLabel>
            <Select
              labelId="item-supplier-label"
              label="Default supplier"
              value={form.defaultSupplierId}
              onChange={(event) => setForm((prev) => ({ ...prev, defaultSupplierId: String(event.target.value) }))}
            >
              <MenuItem value="">None</MenuItem>
              {(suppliers ?? []).map((supplier) => (
                <MenuItem key={supplier.id} value={supplier.id}>{supplier.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="Reorder level"
            size="small"
            fullWidth
            value={form.reorderLevel}
            onChange={(event) => setForm((prev) => ({ ...prev, reorderLevel: event.target.value }))}
            helperText="Optional low-stock threshold."
            slotProps={{ htmlInput: { inputMode: "decimal" } }}
          />
        </Grid>
        {item === null ? (
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              label="Initial stock"
              size="small"
              fullWidth
              value={form.initialStock}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, initialStock: event.target.value }))
              }
              helperText="Writes an opening Restock movement."
              slotProps={{ htmlInput: { inputMode: "decimal" } }}
            />
          </Grid>
        ) : null}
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
        <Grid size={{ xs: 12 }}>
          <TextField
            label="Description"
            size="small"
            fullWidth
            multiline
            minRows={2}
            value={form.description}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, description: event.target.value }))
            }
          />
        </Grid>
      </Grid>
      {item ? (
        <Alert severity="info">
          Stock is changed only through inventory restock, adjustment, service consumption, and
          sales.
        </Alert>
      ) : null}
    </FormDialog>
  );
}
