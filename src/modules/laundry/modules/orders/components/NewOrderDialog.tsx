"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { Route } from "next";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useCustomerOptions, usePrimaryCustomerAddress } from "../../customers/hooks/useCustomers";
import { addressLabel } from "../../customers/services/customerStats";
import type { CustomerOption } from "../../customers/types";
import { createDraft } from "../services/orderService";

type NewOrderDialogProps = {
  open: boolean;
  onClose: () => void;
};

export function NewOrderDialog({ open, onClose }: NewOrderDialogProps) {
  const router = useRouter();
  const customers = useCustomerOptions();
  const [selected, setSelected] = useState<CustomerOption | null>(null);
  const primaryAddress = usePrimaryCustomerAddress(selected?.value ?? null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [previous, setPrevious] = useState(open);
  if (previous !== open) {
    setPrevious(open);
    if (open) {
      setSelected(null);
      setError(null);
    }
  }

  const handleCreate = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const order = await createDraft(selected?.value ?? "");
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
      description="Search for a customer. This creates a draft you can fill with service and item lines."
      error={error}
      busy={saving}
      confirmLabel="Create draft"
      onConfirm={handleCreate}
      maxWidth="xs"
    >
      {customers !== undefined && customers.length === 0 ? (
        <Alert severity="info">Add a customer before creating an order.</Alert>
      ) : null}
      <Autocomplete
        fullWidth
        options={customers ?? []}
        value={selected}
        onChange={(_event, value) => setSelected(value)}
        getOptionLabel={(option) => option.label}
        isOptionEqualToValue={(option, value) => option.value === value.value}
        filterOptions={(options, state) => {
          const needle = state.inputValue.trim().toLowerCase();
          if (needle === "") return options;
          return options.filter((option) => option.label.toLowerCase().includes(needle));
        }}
        noOptionsText="No customers match your search"
        disabled={!hasCustomers}
        autoHighlight
        renderInput={(params) => (
          <TextField
            {...params}
            label="Customer"
            placeholder="Type a customer name"
            size="small"
            required
            autoFocus
          />
        )}
      />
      {selected && primaryAddress ? (
        <Stack spacing={0.25}>
          <Typography variant="caption" color="text.secondary">
            Primary address
          </Typography>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {addressLabel(primaryAddress)}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {primaryAddress.label}
            {primaryAddress.postalCode ? ` · ${primaryAddress.postalCode}` : ""}
          </Typography>
        </Stack>
      ) : null}
    </FormDialog>
  );
}
