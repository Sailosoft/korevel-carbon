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
import { updateOrderHeader, setOrderDueDate } from "../services/orderService";

type OrderSettingsDialogProps = {
  open: boolean;
  order: Order;
  onClose: () => void;
};

function toDueInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

export function OrderSettingsDialog({ open, order, onClose }: OrderSettingsDialogProps) {
  const notify = useUiStore((state) => state.notify);
  const [shippingFee, setShippingFee] = useState(() => formatMoneyInput(order.shippingFee));
  const [allowNegativeStock, setAllowNegativeStock] = useState(order.allowNegativeStock);
  const [dueAt, setDueAt] = useState(() => toDueInput(order.dueAt));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [previous, setPrevious] = useState({ open, orderId: order.id });
  if (previous.open !== open || previous.orderId !== order.id) {
    setPrevious({ open, orderId: order.id });
    if (open) {
      setShippingFee(formatMoneyInput(order.shippingFee));
      setAllowNegativeStock(order.allowNegativeStock);
      setDueAt(toDueInput(order.dueAt));
      setError(null);
    }
  }

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      if (order.status === "Draft") {
        await updateOrderHeader(order.id, {
          shippingFeeMinor: parseMoneyToMinor(shippingFee, "Shipping fee"),
          allowNegativeStock,
        });
      }
      const nextDue = dueAt.trim() === "" ? null : new Date(dueAt).toISOString();
      if (nextDue !== (order.dueAt ?? null)) {
        await setOrderDueDate(order.id, nextDue);
      }
      notify("Order settings updated.", "success");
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
      title={order.status === "Draft" ? "Draft settings" : "Order settings"}
      error={error}
      busy={saving}
      confirmLabel="Save settings"
      onConfirm={handleSave}
      maxWidth="xs"
    >
      <Stack spacing={2}>
        {order.status === "Draft" ? (
          <>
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
          </>
        ) : null}
        <TextField
          label="Due / ETA override"
          type="datetime-local"
          size="small"
          fullWidth
          value={dueAt}
          onChange={(event) => setDueAt(event.target.value)}
          helperText="Clear to recompute from service estimates (confirmed orders)."
          slotProps={{ inputLabel: { shrink: true } }}
        />
      </Stack>
    </FormDialog>
  );
}
