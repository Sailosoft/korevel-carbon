"use client";

import { useState } from "react";
import Alert from "@mui/material/Alert";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import type { Discount, Order, OrderLine } from "../../../db/types";
import { formatMoney } from "../../../lib/money";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { applyDiscount } from "../services/orderTotalsService";
import { DISCOUNT_SCOPE_LABEL } from "../../discounts/types";

type ApplyDiscountDialogProps = {
  open: boolean;
  order: Order;
  lines: OrderLine[];
  discounts: Discount[];
  onClose: () => void;
};

export function ApplyDiscountDialog({
  open,
  order,
  lines,
  discounts,
  onClose,
}: ApplyDiscountDialogProps) {
  const notify = useUiStore((state) => state.notify);
  const [discountId, setDiscountId] = useState("");
  const [lineId, setLineId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [previous, setPrevious] = useState({ open, orderId: order.id });
  if (previous.open !== open || previous.orderId !== order.id) {
    setPrevious({ open, orderId: order.id });
    if (open) {
      setDiscountId("");
      setLineId("");
      setError(null);
    }
  }

  const selected = discounts.find((discount) => discount.id === discountId);

  const handleApply = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await applyDiscount(
        order.id,
        discountId,
        selected?.appliesTo === "OrderLine" ? lineId : undefined,
      );
      const discount = discounts.find((candidate) => candidate.id === discountId);
      notify(`${discount?.code ?? "Discount"} applied.`, "success");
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
      title="Apply discount"
      error={error}
      busy={saving}
      confirmLabel="Apply discount"
      onConfirm={handleApply}
      maxWidth="xs"
    >
      {discounts.length === 0 ? (
        <Alert severity="info">
          No active discounts are valid right now. Create one in the discounts module.
        </Alert>
      ) : null}

      <FormControl fullWidth size="small">
        <InputLabel id="apply-discount-label">Discount</InputLabel>
        <Select
          labelId="apply-discount-label"
          label="Discount"
          displayEmpty
          value={discountId}
          onChange={(event) => {
            setDiscountId(String(event.target.value));
            setLineId("");
          }}
        >
          <MenuItem value="" disabled>
            <em>Select a discount</em>
          </MenuItem>
          {discounts.map((discount) => (
            <MenuItem key={discount.id} value={discount.id}>
              {discount.code} — {discount.name} ({DISCOUNT_SCOPE_LABEL[discount.appliesTo]})
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      {selected ? (
        <Alert severity="info">
          {selected.type === "Percentage"
            ? `${selected.percentage ?? 0}% off ${DISCOUNT_SCOPE_LABEL[
                selected.appliesTo
              ].toLowerCase()}.`
            : `${formatMoney(selected.amount ?? 0)} off ${DISCOUNT_SCOPE_LABEL[
                selected.appliesTo
              ].toLowerCase()}.`}{" "}
          The amount is clamped to the eligible net.
        </Alert>
      ) : null}

      {selected?.appliesTo === "OrderLine" ? (
        <FormControl fullWidth size="small">
          <InputLabel id="apply-discount-line-label">Order line</InputLabel>
          <Select
            labelId="apply-discount-line-label"
            label="Order line"
            displayEmpty
            value={lineId}
            onChange={(event) => setLineId(String(event.target.value))}
          >
            <MenuItem value="" disabled>
              <em>Select a line</em>
            </MenuItem>
            {lines.map((line) => (
              <MenuItem key={line.id} value={line.id}>
                {line.description} · {formatMoney(line.unitPriceSnapshot)} × {line.count}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      ) : null}
    </FormDialog>
  );
}
