"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import Alert from "@mui/material/Alert";
import Checkbox from "@mui/material/Checkbox";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { laundryDb } from "../../../db/database";
import type { Order, Payment, PaymentMethod } from "../../../db/types";
import { formatMoney, formatMoneyInput, parseMoneyToMinor } from "../../../lib/money";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { useSettings } from "../../settings/hooks/useSettings";
import { recordPayment, requestRefund } from "../services/paymentService";
import { PAYMENT_METHOD_OPTIONS } from "../types";

type PaymentMode = "Paid" | "Authorized" | "Pending";

type PaymentDialogProps = {
  open: boolean;
  order: Order | null;
  outstanding: number;
  onClose: () => void;
  onRecorded?: (payment: Payment) => void;
};

export function PaymentDialog({ open, order, outstanding, onClose, onRecorded }: PaymentDialogProps) {
  const notify = useUiStore((state) => state.notify);
  const settings = useSettings();
  const [method, setMethod] = useState<PaymentMethod>("Cash");
  const [mode, setMode] = useState<PaymentMode>("Paid");
  const [amount, setAmount] = useState(() => formatMoneyInput(outstanding));
  const [tendered, setTendered] = useState(() => formatMoneyInput(outstanding));
  const [points, setPoints] = useState("");
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const customerId = order?.customerId ?? null;
  const customer = useLiveQuery(async () => {
    if (!customerId) return null;
    const record = await laundryDb.customers.get(customerId);
    const packages = await laundryDb.customerPackages.where("customerId").equals(customerId).toArray();
    const now = Date.now();
    const credit = packages
      .filter(
        (pkg) =>
          pkg.status === "Active" &&
          pkg.remainingCreditMinor > 0 &&
          (pkg.expiresAt === null || new Date(pkg.expiresAt).getTime() > now),
      )
      .reduce((sum, pkg) => sum + pkg.remainingCreditMinor, 0);
    return { record, credit };
  }, [customerId]);

  const orderId = order?.id ?? null;
  const [previous, setPrevious] = useState({ open, orderId, outstanding });
  if (previous.open !== open || previous.orderId !== orderId || previous.outstanding !== outstanding) {
    setPrevious({ open, orderId, outstanding });
    if (open) {
      setMethod("Cash");
      setMode("Paid");
      setAmount(formatMoneyInput(outstanding));
      setTendered(formatMoneyInput(outstanding));
      setPoints("");
      setReference("");
      setError(null);
    }
  }

  const pointValue = settings?.loyalty.pointValueMinor ?? 0;
  const amountMinor =
    method === "Loyalty"
      ? Math.round(Number(points || 0)) * pointValue
      : (() => {
          try {
            return parseMoneyToMinor(amount, "Payment amount");
          } catch {
            return NaN;
          }
        })();
  const tenderMinor = (() => {
    try {
      return parseMoneyToMinor(tendered, "Cash tendered");
    } catch {
      return NaN;
    }
  })();
  const changeMinor =
    method === "Cash" && mode === "Paid" && Number.isFinite(amountMinor) && Number.isFinite(tenderMinor)
      ? tenderMinor - amountMinor
      : null;

  const handleMethodChange = (next: PaymentMethod) => {
    setMethod(next);
    if (next === "Cash" || next === "StoreCredit" || next === "Loyalty") setMode("Paid");
    setError(null);
  };

  const handleSave = async () => {
    if (saving || !order) return;
    setSaving(true);
    setError(null);
    try {
      const payment = await recordPayment({
        orderId: order.id,
        method,
        amountMinor:
          method === "Loyalty"
            ? 1
            : method === "StoreCredit"
              ? outstanding
              : parseMoneyToMinor(amount, "Payment amount"),
        transactionReference: reference,
        status: method === "Cash" || method === "StoreCredit" || method === "Loyalty" ? "Paid" : mode,
        tenderedAmountMinor:
          method === "Cash" && mode === "Paid" ? parseMoneyToMinor(tendered, "Cash tendered") : undefined,
        pointsToRedeem: method === "Loyalty" ? Number(points) : undefined,
      });
      notify(
        `${payment.status} ${formatMoney(payment.amount)} recorded${payment.changeAmount ? ` · change ${formatMoney(payment.changeAmount)}` : ""}.`,
        "success",
      );
      onRecorded?.(payment);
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
      confirmLabel={mode === "Paid" ? "Record payment" : `Record ${mode.toLowerCase()}`}
      onConfirm={handleSave}
      maxWidth="xs"
    >
      <FormControl fullWidth size="small">
        <InputLabel id="payment-method-label">Method</InputLabel>
        <Select labelId="payment-method-label" label="Method" value={method} onChange={(event) => handleMethodChange(event.target.value as PaymentMethod)}>
          {PAYMENT_METHOD_OPTIONS.map((option) => (
            <MenuItem key={option.value} value={option.value}>
              {option.label}
              {option.value === "StoreCredit" && customer ? ` (${formatMoney(customer.credit)})` : ""}
              {option.value === "Loyalty" && customer ? ` (${customer.record?.loyaltyPoints ?? 0} pts)` : ""}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      {method !== "Cash" && method !== "StoreCredit" && method !== "Loyalty" ? (
        <FormControl fullWidth size="small">
          <InputLabel id="payment-mode-label">Timing</InputLabel>
          <Select labelId="payment-mode-label" label="Timing" value={mode} onChange={(event) => setMode(event.target.value as PaymentMode)}>
            <MenuItem value="Paid">Collect now</MenuItem>
            <MenuItem value="Authorized">Authorize hold</MenuItem>
            <MenuItem value="Pending">Pending collection</MenuItem>
          </Select>
        </FormControl>
      ) : null}

      {method === "Loyalty" ? (
        <>
          <TextField
            label="Points to redeem"
            size="small"
            fullWidth
            value={points}
            onChange={(event) => setPoints(event.target.value)}
            helperText={`Available: ${customer?.record?.loyaltyPoints ?? 0} points · ${formatMoney(pointValue)} per point · minimum ${settings?.loyalty.minRedeemPoints ?? 0}`}
            slotProps={{ htmlInput: { inputMode: "numeric" } }}
          />
          {Number.isFinite(amountMinor) && amountMinor > 0 ? (
            <Alert severity="info">Redeems {points} points for {formatMoney(amountMinor)}.</Alert>
          ) : null}
        </>
      ) : (
        <>
          <TextField
            label="Amount (PHP)"
            size="small"
            fullWidth
            autoFocus
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
              if (method === "Cash") setTendered(event.target.value);
            }}
            disabled={method === "StoreCredit"}
            helperText={
              method === "StoreCredit"
                ? `Will use ${formatMoney(outstanding)} store credit`
                : `Maximum ${formatMoney(outstanding)}${amountMinor < outstanding ? " · recorded as deposit" : ""}`
            }
            slotProps={{ htmlInput: { inputMode: "decimal" } }}
          />
          {method === "Cash" && mode === "Paid" ? (
            <TextField
              label="Cash tendered (PHP)"
              size="small"
              fullWidth
              value={tendered}
              onChange={(event) => setTendered(event.target.value)}
              helperText={
                changeMinor === null || !Number.isFinite(changeMinor)
                  ? "Enter cash received"
                  : changeMinor < 0
                    ? `Insufficient: short ${formatMoney(-changeMinor)}`
                    : `Change due: ${formatMoney(changeMinor)}`
              }
              error={changeMinor !== null && changeMinor < 0}
              slotProps={{ htmlInput: { inputMode: "decimal" } }}
            />
          ) : null}
        </>
      )}

      {method === "StoreCredit" ? (
        <FormControlLabel
          control={<Checkbox checked disabled />}
          label={<Typography variant="body2">Amount uses outstanding balance automatically</Typography>}
        />
      ) : null}

      <TextField
        label={mode === "Authorized" ? "Authorization code / reference" : "Reference"}
        size="small"
        fullWidth
        value={reference}
        onChange={(event) => setReference(event.target.value)}
      />
      <Stack>
        <Typography variant="caption" color="text.secondary">
          Payments cannot exceed the outstanding balance. Authorized and pending amounts reserve balance until captured or voided.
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
      const refund = await requestRefund({ paymentId: payment.id, amountMinor, reason });
      notify(`Refund request for ${formatMoney(refund.amount)} created (pending approval).`, "success");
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
      title="Request refund"
      description={
        payment
          ? `${formatMoney(payment.amount)} paid · ${formatMoney(refundedSoFar)} already refunded. Refunds need approval before issuance.`
          : undefined
      }
      error={error}
      busy={saving}
      confirmLabel="Submit refund request"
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

type ReasonDialogProps = {
  open: boolean;
  title: string;
  description?: string;
  label: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
};

export function ReasonDialog({ open, title, description, label, confirmLabel, onClose, onConfirm }: ReasonDialogProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [previousOpen, setPreviousOpen] = useState(open);
  if (previousOpen !== open) {
    setPreviousOpen(open);
    if (open) {
      setReason("");
      setError(null);
    }
  }

  const handleSave = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      error={error}
      busy={busy}
      confirmLabel={confirmLabel}
      destructive
      onConfirm={handleSave}
      maxWidth="xs"
    >
      <TextField
        label={label}
        size="small"
        fullWidth
        multiline
        minRows={2}
        autoFocus
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
    </FormDialog>
  );
}
