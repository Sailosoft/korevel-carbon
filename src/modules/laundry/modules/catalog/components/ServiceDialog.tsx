"use client";

import { useState } from "react";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { Item, Service, ServiceConsumable } from "../../../db/types";
import { formatMoneyInput, parseMoneyToMinor } from "../../../lib/money";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { saveService } from "../services/serviceService";
import { ITEM_UNIT_LABEL } from "../types";
import { useCategories } from "../hooks/useCatalog";

type ConsumableForm = {
  itemId: string;
  quantity: string;
};

type FormState = {
  sku: string;
  name: string;
  description: string;
  price: string;
  cost: string;
  categoryId: string;
  estimatedMinutes: string;
  isActive: boolean;
  consumables: ConsumableForm[];
};

function buildForm(service: Service | null, consumables: ServiceConsumable[]): FormState {
  if (service) {
    return {
      sku: service.sku ?? "",
      name: service.name,
      description: service.description,
      price: formatMoneyInput(service.value),
      cost: formatMoneyInput(service.cost ?? 0),
      categoryId: service.categoryId ?? "",
      estimatedMinutes: service.estimatedMinutes === null ? "" : String(service.estimatedMinutes),
      isActive: service.isActive,
      consumables: consumables.map((consumable) => ({
        itemId: consumable.itemId,
        quantity: String(consumable.quantity),
      })),
    };
  }
  return {
    sku: "",
    name: "",
    description: "",
    price: "0.00",
    cost: "0.00",
    categoryId: "",
    estimatedMinutes: "",
    isActive: true,
    consumables: [],
  };
}

type ServiceDialogProps = {
  open: boolean;
  service: Service | null;
  consumables: ServiceConsumable[];
  items: Item[];
  onClose: () => void;
};

export function ServiceDialog({
  open,
  service,
  consumables,
  items,
  onClose,
}: ServiceDialogProps) {
  const notify = useUiStore((state) => state.notify);
  const categories = useCategories();
  const [form, setForm] = useState<FormState>(() => buildForm(service, consumables));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const serviceId = service?.id ?? null;
  const [previous, setPrevious] = useState({ open, serviceId });
  if (previous.open !== open || previous.serviceId !== serviceId) {
    setPrevious({ open, serviceId });
    if (open) {
      setForm(buildForm(service, consumables));
      setError(null);
    }
  }

  const itemsById = new Map(items.map((item) => [item.id, item]));

  const updateConsumable = (index: number, patch: Partial<ConsumableForm>) => {
    setForm((prev) => ({
      ...prev,
      consumables: prev.consumables.map((row, current) =>
        current === index ? { ...row, ...patch } : row,
      ),
    }));
  };

  const addConsumable = () => {
    setForm((prev) => ({ ...prev, consumables: [...prev.consumables, { itemId: "", quantity: "1" }] }));
  };

  const removeConsumable = (index: number) => {
    setForm((prev) => ({
      ...prev,
      consumables: prev.consumables.filter((_row, current) => current !== index),
    }));
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const priceMinor = parseMoneyToMinor(form.price, "Service price");
      const costMinor = parseMoneyToMinor(form.cost.trim() === "" ? "0.00" : form.cost, "Service cost");
      const estimatedMinutes =
        form.estimatedMinutes.trim() === "" ? null : Number(form.estimatedMinutes);
      if (
        estimatedMinutes !== null &&
        (!Number.isFinite(estimatedMinutes) || estimatedMinutes < 0)
      ) {
        throw new Error("Estimated minutes must be zero or greater.");
      }

      const rows = form.consumables.filter((row) => row.itemId !== "");
      const parsedConsumables = rows.map((row) => {
        const quantity = Number(row.quantity);
        if (!Number.isFinite(quantity) || quantity <= 0) {
          throw new Error("Recipe quantities must be greater than zero.");
        }
        return { itemId: row.itemId, quantity };
      });

      const saved = await saveService({
        id: service?.id,
        sku: form.sku,
        name: form.name,
        description: form.description,
        valueMinor: priceMinor,
        costMinor,
        categoryId: form.categoryId === "" ? null : form.categoryId,
        estimatedMinutes,
        isActive: form.isActive,
        consumables: parsedConsumables,
      });
      notify(service ? `${saved.name} updated.` : `${saved.name} added.`, "success");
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
      title={service ? "Edit service" : "Add service"}
      error={error}
      busy={saving}
      maxWidth="md"
      actions={
        <>
          <Button onClick={onClose} color="inherit" disabled={saving}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? "Saving…" : service ? "Save changes" : "Create service"}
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
            label="Service name"
            size="small"
            fullWidth
            required
            autoFocus
            value={form.name}
            onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="Price (PHP)"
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
            label="Cost (PHP)"
            size="small"
            fullWidth
            value={form.cost}
            onChange={(event) => setForm((prev) => ({ ...prev, cost: event.target.value }))}
            helperText="Labor / overhead per unit"
            slotProps={{ htmlInput: { inputMode: "decimal" } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="Estimated minutes"
            size="small"
            fullWidth
            value={form.estimatedMinutes}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, estimatedMinutes: event.target.value }))
            }
            slotProps={{ htmlInput: { inputMode: "numeric" } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <FormControl fullWidth size="small">
            <InputLabel id="service-category-label">Category</InputLabel>
            <Select
              labelId="service-category-label"
              label="Category"
              value={form.categoryId}
              onChange={(event) => setForm((prev) => ({ ...prev, categoryId: String(event.target.value) }))}
            >
              <MenuItem value="">Uncategorized</MenuItem>
              {(categories ?? [])
                .filter((category) => category.kind === "Service" || category.kind === "Both")
                .map((category) => (
                  <MenuItem key={category.id} value={category.id}>{category.name}</MenuItem>
                ))}
            </Select>
          </FormControl>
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

      <Stack spacing={1}>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
          <Typography variant="subtitle2">Recipe (items consumed per service)</Typography>
          <Button size="small" startIcon={<AddIcon />} onClick={addConsumable}>
            Add item
          </Button>
        </Stack>

        {form.consumables.length === 0 ? (
          <Alert severity="info">
            No recipe items. This service posts no stock consumption when it is ready.
          </Alert>
        ) : (
          form.consumables.map((row, index) => {
            const item = itemsById.get(row.itemId);
            return (
              <Stack
                key={`${row.itemId}-${index}`}
                direction={{ xs: "column", sm: "row" }}
                spacing={1}
                sx={{ alignItems: { xs: "stretch", sm: "center" } }}
              >
                <FormControl size="small" sx={{ flex: 1 }}>
                  <InputLabel id={`service-recipe-item-${index}`}>Item</InputLabel>
                  <Select
                    labelId={`service-recipe-item-${index}`}
                    label="Item"
                    displayEmpty
                    value={row.itemId}
                    onChange={(event) => updateConsumable(index, { itemId: String(event.target.value) })}
                  >
                    <MenuItem value="" disabled>
                      <em>Select an item</em>
                    </MenuItem>
                    {items.map((option) => (
                      <MenuItem key={option.id} value={option.id}>
                        {option.name} ({ITEM_UNIT_LABEL[option.unit]})
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <TextField
                  label="Quantity"
                  size="small"
                  value={row.quantity}
                  onChange={(event) => updateConsumable(index, { quantity: event.target.value })}
                  helperText={item ? ITEM_UNIT_LABEL[item.unit] : undefined}
                  slotProps={{ htmlInput: { inputMode: "decimal" } }}
                  sx={{ width: { xs: "100%", sm: 160 } }}
                />
                <IconButton
                  aria-label="Remove recipe item"
                  color="error"
                  onClick={() => removeConsumable(index)}
                  sx={{ alignSelf: { xs: "flex-end", sm: "auto" } }}
                >
                  <DeleteOutlineIcon />
                </IconButton>
              </Stack>
            );
          })
        )}
      </Stack>
    </FormDialog>
  );
}
