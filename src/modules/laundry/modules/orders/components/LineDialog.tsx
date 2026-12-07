"use client";

import { useState } from "react";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import Grid from "@mui/material/Grid";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { Order, OrderLine } from "../../../db/types";
import { DEFAULT_TAX_RATE, formatMoneyInput, parseMoneyToMinor } from "../../../lib/money";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { useActiveItems, useActiveServices } from "../../catalog/hooks/useCatalog";
import { addLine, updateLine } from "../services/lineService";
import type { LineInput } from "../types";

type LineType = LineInput["lineType"];

type FormState = {
  lineType: LineType;
  serviceId: string;
  itemId: string;
  description: string;
  customPrice: string;
  count: string;
  taxRate: string;
};

function buildForm(line: OrderLine | null): FormState {
  if (line) {
    return {
      lineType: line.lineType,
      serviceId: line.serviceId ?? "",
      itemId: line.itemId ?? "",
      description: line.description,
      customPrice: formatMoneyInput(line.unitPriceSnapshot),
      count: String(line.count),
      taxRate: String(line.taxRate),
    };
  }
  return {
    lineType: "Service",
    serviceId: "",
    itemId: "",
    description: "",
    customPrice: "0.00",
    count: "1",
    taxRate: String(DEFAULT_TAX_RATE),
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
  const services = useActiveServices();
  const items = useActiveItems();
  const [form, setForm] = useState<FormState>(() => buildForm(line));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const lineId = line?.id ?? null;
  const [previous, setPrevious] = useState({ open, lineId });
  if (previous.open !== open || previous.lineId !== lineId) {
    setPrevious({ open, lineId });
    if (open) {
      setForm(buildForm(line));
      setError(null);
    }
  }

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const count = Number(form.count);
      const taxRate = Number(form.taxRate);

      if (line) {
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

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={line ? "Edit line" : "Add line"}
      error={error}
      busy={saving}
      actions={
        <>
          <Button onClick={onClose} color="inherit" disabled={saving}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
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
            onChange={(event) => setForm((prev) => ({ ...prev, serviceId: String(event.target.value) }))}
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
            />
          </Grid>
        </Grid>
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
          />
        </Grid>
      </Grid>
    </FormDialog>
  );
}
