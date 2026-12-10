"use client";

import { useState } from "react";
import FormControlLabel from "@mui/material/FormControlLabel";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import type { Order } from "../../../db/types";
import { formatMoneyInput, parseMoneyToMinor } from "../../../lib/money";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { updateOrderHeader } from "../services/orderService";

type OrderSettingsDialogProps = {
  open: boolean;
  order: Order;
  onClose: () => void;
};

export function OrderSettingsDialog({ open, order, onClose }: OrderSettingsDialogProps) {
  const notify = useUiStore((state) => state.notify);
  const [shippingFee, setShippingFee] = useState(() => formatMoneyInput(order.shippingFee));
  const [allowNegativeStock, setAllowNegativeStock] = useState(order.allowNegativeStock);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [previous, setPrevious] = useState({ open, orderId: order.id });
  if (previous.open !== open || previous.orderId !== order.id) {
    setPrevious({ open, orderId: order.id });
    if (open) {
      setShippingFee(formatMoneyInput(order.shippingFee));
      setAllowNegativeStock(order.allowNegativeStock);
      setError(null);
    }
  }

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await updateOrderHeader(order.id, {
        shippingFeeMinor: parseMoneyToMinor(shippingFee, "Shipping fee"),
        allowNegativeStock,
      });
      notify("Draft settings updated.", "success");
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
      title="Draft settings"
      error={error}
      busy={saving}
      confirmLabel="Save settings"
      onConfirm={handleSave}
      maxWidth="xs"
    >
      <Stack spacing={2}>
        <TextField
          label="Shipping fee (PHP)"
          size="small"
          fullWidth
          value={shippingFee}
          onChange={(event) => setShippingFee(event.target.value)}
          slotProps={{ htmlInput: { inputMode: "decimal" } }}
        />
        <FormControlLabel
          control={
            <Switch
              checked={allowNegativeStock}
              onChange={(event) => setAllowNegativeStock(event.target.checked)}
            />
          }
          label="Allow negative stock"
        />
      </Stack>
    </FormDialog>
  );
}
