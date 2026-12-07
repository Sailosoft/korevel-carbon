"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import type { Route } from "next";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useCustomerOptions } from "../../customers/hooks/useCustomers";
import { createDraft } from "../services/orderService";

type NewOrderDialogProps = {
  open: boolean;
  onClose: () => void;
};

export function NewOrderDialog({ open, onClose }: NewOrderDialogProps) {
  const router = useRouter();
  const customers = useCustomerOptions();
  const [customerId, setCustomerId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [previous, setPrevious] = useState(open);
  if (previous !== open) {
    setPrevious(open);
    if (open) {
      setCustomerId("");
      setError(null);
    }
  }

  const handleCreate = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const order = await createDraft(customerId);
      onClose();
      router.push(`/modules/laundry/orders/${order.id}` as Route);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  const hasCustomers = customers !== undefined && customers.length > 0;

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title="New order"
      description="Pick a customer. This creates a draft you can fill with service and item lines."
      error={error}
      busy={saving}
      confirmLabel="Create draft"
      onConfirm={handleCreate}
      maxWidth="xs"
    >
      {customers !== undefined && customers.length === 0 ? (
        <Alert severity="info">Add a customer before creating an order.</Alert>
      ) : null}
      <FormControl fullWidth size="small" required>
        <InputLabel id="new-order-customer-label">Customer</InputLabel>
        <Select
          labelId="new-order-customer-label"
          label="Customer"
          displayEmpty
          value={customerId}
          disabled={!hasCustomers}
          onChange={(event) => setCustomerId(String(event.target.value))}
        >
          <MenuItem value="" disabled>
            <em>Select a customer</em>
          </MenuItem>
          {(customers ?? []).map((option) => (
            <MenuItem key={option.value} value={option.value}>
              {option.label}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
    </FormDialog>
  );
}
