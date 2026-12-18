"use client";

import { useEffect, useRef, useState } from "react";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { Order, OrderLine } from "../../../db/types";
import { formatMoneyInput, parseMoneyToMinor } from "../../../lib/money";
import { useSettings } from "../../settings/hooks/useSettings";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import {
  useItemOptions,
  useItems,
  useServiceConsumables,
  useServiceOptions,
} from "../../catalog/hooks/useCatalog";
import { ITEM_UNIT_LABEL } from "../../catalog/types";
import { useOrderLineConsumables } from "../hooks/useOrders";
import {
  addLine,
  updateLine,
  updateLineConsumables,
} from "../services/lineService";
import type { LineInput } from "../types";

type LineType = LineInput["lineType"];

type ConsumableForm = {
  itemId: string;
  quantity: string;
};

type FormState = {
  lineType: LineType;
  serviceId: string;
  itemId: string;
  description: string;
  customPrice: string;
  count: string;
  taxRate: string;
  consumables: ConsumableForm[];
};

function buildForm(line: OrderLine | null, defaultTaxRate = 0): FormState {
  if (line) {
    return {
      lineType: line.lineType,
      serviceId: line.serviceId ?? "",
      itemId: line.itemId ?? "",
      description: line.description,
      customPrice: formatMoneyInput(line.unitPriceSnapshot),
      count: String(line.count),
      taxRate: String(line.taxRate),
      consumables: [],
    };
  }
  return {
    lineType: "Service",
    serviceId: "",
    itemId: "",
    description: "",
    customPrice: "0.00",
    count: "1",
    taxRate: String(defaultTaxRate),
    consumables: [],
  };
}

type LineDialogProps = {
  open: boolean;
  order: Order;
  line: OrderLine | null;
  onClose: () => void;
};

export function LineDialog({ open, order, line, onClose }: LineDialogProps) {
  const notify = useUiStore((state) => state.notify);
  const services = useServiceOptions();
  const items = useItemOptions();
  const allItems = useItems();
  const serviceConsumables = useServiceConsumables();
  const lineConsumables = useOrderLineConsumables(line?.id ?? null);
  const settings = useSettings();
  const defaultTaxRate = settings?.defaultTaxRate ?? 0;
  const [form, setForm] = useState<FormState>(() => buildForm(line, defaultTaxRate));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const appliedLine = useRef<string | null>(null);

  const lineId = line?.id ?? null;
  const [previous, setPrevious] = useState({ open, lineId });
  if (previous.open !== open || previous.lineId !== lineId) {
    setPrevious({ open, lineId });
    if (open) {
      setForm(buildForm(line, defaultTaxRate));
      setError(null);
    }
  }

  useEffect(() => {
    appliedLine.current = null;
  }, [open, lineId]);

  useEffect(() => {
    if (!open || !line || line.lineType !== "Service") return;
    const hasSnapshot = line.consumablesSnapshotAt != null;
    if (hasSnapshot && lineConsumables === undefined) return;
    if (!hasSnapshot && serviceConsumables === undefined) return;
    if (appliedLine.current === line.id) return;
    appliedLine.current = line.id;
    const rows = hasSnapshot
      ? (lineConsumables ?? []).map((row) => ({
          itemId: row.itemId,
          quantity: String(row.quantity),
        }))
      : (serviceConsumables ?? [])
          .filter((row) => row.serviceId === line.serviceId)
          .map((row) => ({ itemId: row.itemId, quantity: String(row.quantity) }));
    setForm((prev) => ({ ...prev, consumables: rows }));
  }, [open, line, lineConsumables, serviceConsumables]);

  const itemsById = new Map((allItems ?? []).map((item) => [item.id, item]));
  const canEditConsumables =
    !line ||
    (line.lineType === "Service" &&
      (order.status === "Draft" ||
        (order.status === "Confirmed" &&
          line.status === "Received" &&
          line.consumptionPostedAt === null)));
  const recipeLoading =
    (line?.lineType === "Service" &&
      (line.consumablesSnapshotAt != null
        ? lineConsumables === undefined
        : serviceConsumables === undefined)) ||
    (!line &&
      form.lineType === "Service" &&
      form.serviceId !== "" &&
      serviceConsumables === undefined);

  const updateConsumable = (index: number, patch: Partial<ConsumableForm>) => {
    setForm((prev) => ({
      ...prev,
      consumables: prev.consumables.map((row, current) =>
        current === index ? { ...row, ...patch } : row,
      ),
    }));
  };

  const addConsumable = () => {
    setForm((prev) => ({
      ...prev,
      consumables: [...prev.consumables, { itemId: "", quantity: "1" }],
    }));
  };

  const removeConsumable = (index: number) => {
    setForm((prev) => ({
      ...prev,
      consumables: prev.consumables.filter((_row, current) => current !== index),
    }));
  };

  const handleServiceChange = (serviceId: string) => {
    const defaults = (serviceConsumables ?? [])
      .filter((row) => row.serviceId === serviceId)
      .map((row) => ({ itemId: row.itemId, quantity: String(row.quantity) }));
    setForm((prev) => ({
      ...prev,
      serviceId,
      consumables: defaults,
    }));
  };

  const parseConsumables = (): LineInput["consumables"] =>
    form.consumables
      .filter((row) => row.itemId !== "")
      .map((row) => {
        const quantity = Number(row.quantity);
        if (!Number.isFinite(quantity) || quantity <= 0) {
          throw new Error("Consumed item quantities must be greater than zero.");
        }
        return { itemId: row.itemId, quantity };
      });

  const handleSave = async () => {
    if (saving) return;
    if (recipeLoading) {
      setError("Loading the service recipe. Try again in a moment.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const count = Number(form.count);
      const taxRate = Number(form.taxRate);
      if (!Number.isFinite(count) || count <= 0) {
        throw new Error("Count must be greater than zero.");
      }
      if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
        throw new Error("Tax rate must be between 0 and 100.");
      }
      const consumables = form.lineType === "Service" ? parseConsumables() : undefined;

      if (line) {
        if (order.status !== "Draft") {
          if (line.lineType === "Service" && canEditConsumables) {
            await updateLineConsumables(line.id, consumables ?? []);
            notify(`${line.description} consumed items updated.`, "success");
            onClose();
            return;
          }
          throw new Error("This line can no longer be edited.");
        }

        if (line.lineType === "Service") {
          await updateLineConsumables(line.id, consumables ?? []);
        }
        const updated = await updateLine(line.id, { count, taxRate });
        notify(`${updated.description} updated.`, "success");
      } else {
        const input: LineInput = {
          lineType: form.lineType,
          count,
          taxRate,
          serviceId: form.lineType === "Service" ? form.serviceId : undefined,
          itemId: form.lineType === "Item" ? form.itemId : undefined,
          description: form.lineType === "Custom" ? form.description : undefined,
          unitPriceMinor:
            form.lineType === "Custom"
              ? parseMoneyToMinor(form.customPrice, "Custom line price")
              : undefined,
          consumables: form.lineType === "Service" ? consumables : undefined,
        };
        const created = await addLine(order.id, input);
        notify(`${created.description} added.`, "success");
      }
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  const showConsumables = !line
    ? form.lineType === "Service"
    : line.lineType === "Service" && canEditConsumables;

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={line ? "Edit line" : "Add line"}
      error={error}
      busy={saving}
      maxWidth="md"
      actions={
        <>
          <Button onClick={onClose} color="inherit" disabled={saving}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving || recipeLoading}>
            {saving ? "Saving…" : line ? "Save line" : "Add line"}
          </Button>
        </>
      }
    >
      {line ? (
        <Stack spacing={1}>
          <Typography variant="subtitle2">{line.description}</Typography>
          <Typography variant="body2" color="text.secondary">
            {line.lineType} line · unit price fixed at {formatMoneyInput(line.unitPriceSnapshot)}
          </Typography>
        </Stack>
      ) : (
        <FormControl fullWidth size="small">
          <InputLabel id="line-type-label">Line type</InputLabel>
          <Select
            labelId="line-type-label"
            label="Line type"
            value={form.lineType}
            onChange={(event) =>
              setForm((prev) => ({
                ...prev,
                lineType: event.target.value as LineType,
                serviceId: "",
                itemId: "",
                consumables: [],
              }))
            }
          >
            <MenuItem value="Service">Service</MenuItem>
            <MenuItem value="Item">Item add-on</MenuItem>
            <MenuItem value="Custom">Custom line</MenuItem>
          </Select>
        </FormControl>
      )}

      {!line && form.lineType === "Service" ? (
        <FormControl fullWidth size="small">
          <InputLabel id="line-service-label">Service</InputLabel>
          <Select
            labelId="line-service-label"
            label="Service"
            displayEmpty
            value={form.serviceId}
            disabled={serviceConsumables === undefined}
            onChange={(event) => handleServiceChange(String(event.target.value))}
          >
            <MenuItem value="" disabled>
              <em>Select a service</em>
            </MenuItem>
            {(services ?? []).map((option) => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      ) : null}

      {!line && form.lineType === "Item" ? (
        <FormControl fullWidth size="small">
          <InputLabel id="line-item-label">Item</InputLabel>
          <Select
            labelId="line-item-label"
            label="Item"
            displayEmpty
            value={form.itemId}
            onChange={(event) => setForm((prev) => ({ ...prev, itemId: String(event.target.value) }))}
          >
            <MenuItem value="" disabled>
              <em>Select an item</em>
            </MenuItem>
            {(items ?? []).map((option) => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      ) : null}

      {!line && form.lineType === "Custom" ? (
        <Grid container spacing={2}>
          <Grid size={{ xs: 12 }}>
            <TextField
              label="Description"
              size="small"
              fullWidth
              required
              value={form.description}
              onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TextField
              label="Unit price (PHP)"
              size="small"
              fullWidth
              required
              value={form.customPrice}
              onChange={(event) => setForm((prev) => ({ ...prev, customPrice: event.target.value }))}
              slotProps={{ htmlInput: { inputMode: "decimal" } }}
            />
          </Grid>
        </Grid>
      ) : null}

      {showConsumables ? (
        <Stack spacing={1}>
          <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
            <Typography variant="subtitle2">Consumed items for this order</Typography>
            <Button size="small" startIcon={<AddIcon />} onClick={addConsumable}>
              Add item
            </Button>
          </Stack>
          <Typography variant="caption" color="text.secondary">
            Defaults come from the service recipe. Changes here only affect this order line.
          </Typography>
          {form.consumables.length === 0 ? (
            <Alert severity="info">
              This line consumes no stock. Add an item only if this order uses something different
              from the default recipe.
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
                    <InputLabel id={`line-consumable-item-${index}`}>Item</InputLabel>
                    <Select
                      labelId={`line-consumable-item-${index}`}
                      label="Item"
                      displayEmpty
                      value={row.itemId}
                      onChange={(event) =>
                        updateConsumable(index, { itemId: String(event.target.value) })
                      }
                    >
                      <MenuItem value="" disabled>
                        <em>Select an item</em>
                      </MenuItem>
                      {(allItems ?? []).map((option) => (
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
                    aria-label="Remove consumed item"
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
      ) : null}

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            label="Count"
            size="small"
            fullWidth
            required
            value={form.count}
            onChange={(event) => setForm((prev) => ({ ...prev, count: event.target.value }))}
            slotProps={{ htmlInput: { inputMode: "numeric" } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            label="Tax rate (%)"
            size="small"
            fullWidth
            value={form.taxRate}
            onChange={(event) => setForm((prev) => ({ ...prev, taxRate: event.target.value }))}
            helperText="0–100, snapshotted on the line."
            slotProps={{ htmlInput: { inputMode: "decimal" } }}
          />
        </Grid>
      </Grid>
    </FormDialog>
  );
}
