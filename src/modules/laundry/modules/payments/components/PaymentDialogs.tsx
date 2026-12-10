"use client";

import { useState } from "react";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { Order, Payment, PaymentMethod } from "../../../db/types";
import { formatMoney, formatMoneyInput, parseMoneyToMinor } from "../../../lib/money";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { recordPayment, refundPayment } from "../services/paymentService";
import { PAYMENT_METHOD_OPTIONS } from "../types";

type PaymentDialogProps = {
  open: boolean;
  order: Order | null;
  outstanding: number;
  onClose: () => void;
};

export function PaymentDialog({ open, order, outstanding, onClose }: PaymentDialogProps) {
  const notify = useUiStore((state) => state.notify);
  const [method, setMethod] = useState<PaymentMethod>("Cash");
  const [amount, setAmount] = useState(() => formatMoneyInput(outstanding));
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const orderId = order?.id ?? null;
  const [previous, setPrevious] = useState({ open, orderId, outstanding });
  if (previous.open !== open || previous.orderId !== orderId || previous.outstanding !== outstanding) {
    setPrevious({ open, orderId, outstanding });
    if (open) {
      setMethod("Cash");
      setAmount(formatMoneyInput(outstanding));
      setReference("");
      setError(null);
    }
  }

  const handleSave = async () => {
    if (saving || !order) return;
    setSaving(true);
    setError(null);
    try {
      const amountMinor = parseMoneyToMinor(amount, "Payment amount");
      const payment = await recordPayment({
        orderId: order.id,
        method,
        amountMinor,
        transactionReference: reference,
      });
      notify(`Payment of ${formatMoney(payment.amount)} recorded.`, "success");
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
      title="Collect payment"
      description={order ? `Outstanding balance: ${formatMoney(outstanding)}` : undefined}
      error={error}
      busy={saving}
      confirmLabel="Record payment"
      onConfirm={handleSave}
      maxWidth="xs"
    >
      <FormControl fullWidth size="small">
        <InputLabel id="payment-method-label">Method</InputLabel>
        <Select
          labelId="payment-method-label"
          label="Method"
          value={method}
          onChange={(event) => setMethod(event.target.value as PaymentMethod)}
        >
          {PAYMENT_METHOD_OPTIONS.map((option) => (
            <MenuItem key={option.value} value={option.value}>
              {option.label}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      <TextField
        label="Amount (PHP)"
        size="small"
        fullWidth
        autoFocus
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        helperText={`Maximum ${formatMoney(outstanding)}`}
        slotProps={{ htmlInput: { inputMode: "decimal" } }}
      />
      <TextField
        label="Reference"
        size="small"
        fullWidth
        value={reference}
        onChange={(event) => setReference(event.target.value)}
      />
      <Stack>
        <Typography variant="caption" color="text.secondary">
          Payments cannot exceed the outstanding balance in this mockup.
        </Typography>
      </Stack>
    </FormDialog>
  );
}

type RefundDialogProps = {
  open: boolean;
  payment: Payment | null;
  refundedSoFar: number;
  onClose: () => void;
};

export function RefundDialog({ open, payment, refundedSoFar, onClose }: RefundDialogProps) {
  const notify = useUiStore((state) => state.notify);
  const remaining = payment ? payment.amount - refundedSoFar : 0;
  const [amount, setAmount] = useState(() => formatMoneyInput(remaining));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const paymentId = payment?.id ?? null;
  const [previous, setPrevious] = useState({ open, paymentId, remaining });
  if (previous.open !== open || previous.paymentId !== paymentId || previous.remaining !== remaining) {
    setPrevious({ open, paymentId, remaining });
    if (open) {
      setAmount(formatMoneyInput(remaining));
      setReason("");
      setError(null);
    }
  }

  const handleSave = async () => {
    if (saving || !payment) return;
    setSaving(true);
    setError(null);
    try {
      const amountMinor = parseMoneyToMinor(amount, "Refund amount");
      const refund = await refundPayment({
        paymentId: payment.id,
        amountMinor,
        reason,
      });
      notify(`Refund of ${formatMoney(refund.amount)} recorded.`, "success");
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
      title="Issue refund"
      description={
        payment
          ? `${formatMoney(payment.amount)} paid · ${formatMoney(refundedSoFar)} already refunded`
          : undefined
      }
      error={error}
      busy={saving}
      confirmLabel="Record refund"
      onConfirm={handleSave}
      maxWidth="xs"
    >
      <TextField
        label="Amount (PHP)"
        size="small"
        fullWidth
        autoFocus
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        helperText={`Maximum ${formatMoney(Math.max(0, remaining))}`}
        slotProps={{ htmlInput: { inputMode: "decimal" } }}
      />
      <TextField
        label="Reason"
        size="small"
        fullWidth
        multiline
        minRows={2}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
    </FormDialog>
  );
}
