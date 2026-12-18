"use client";

import { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import Radio from "@mui/material/Radio";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import StarIcon from "@mui/icons-material/Star";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import type { Customer, CustomerAddress, CustomerContact } from "../../../db/types";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { saveCustomer } from "../services/customerService";

type ContactForm = {
  id?: string;
  contactNumber: string;
  isMain: boolean;
};

type AddressForm = {
  id?: string;
  label: string;
  line1: string;
  line2: string;
  city: string;
  region: string;
  postalCode: string;
  notes: string;
  isPrimary: boolean;
};

type FormState = {
  name: string;
  email: string;
  notes: string;
  contacts: ContactForm[];
  addresses: AddressForm[];
};

function buildForm(
  customer: Customer | null,
  contacts: CustomerContact[],
  addresses: CustomerAddress[],
): FormState {
  if (customer) {
    return {
      name: customer.name,
      email: customer.email ?? "",
      notes: customer.notes ?? "",
      contacts: contacts.map((contact) => ({
        id: contact.id,
        contactNumber: contact.contactNumber,
        isMain: contact.isMain,
      })),
      addresses: addresses.map((address) => ({
        id: address.id,
        label: address.label,
        line1: address.line1,
        line2: address.line2 ?? "",
        city: address.city,
        region: address.region ?? "",
        postalCode: address.postalCode ?? "",
        notes: address.notes ?? "",
        isPrimary: address.isPrimary,
      })),
    };
  }
  return { name: "", email: "", notes: "", contacts: [], addresses: [] };
}

type CustomerDialogProps = {
  open: boolean;
  customer: Customer | null;
  contacts: CustomerContact[];
  addresses: CustomerAddress[];
  onClose: () => void;
};

export function CustomerDialog({
  open,
  customer,
  contacts,
  addresses,
  onClose,
}: CustomerDialogProps) {
  const notify = useUiStore((state) => state.notify);
  const [form, setForm] = useState<FormState>(() => buildForm(customer, contacts, addresses));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const customerId = customer?.id ?? null;
  const [previous, setPrevious] = useState({ open, customerId });
  if (previous.open !== open || previous.customerId !== customerId) {
    setPrevious({ open, customerId });
    if (open) {
      setForm(buildForm(customer, contacts, addresses));
      setError(null);
    }
  }

  const updateContact = (index: number, contactNumber: string) => {
    setForm((prev) => ({
      ...prev,
      contacts: prev.contacts.map((contact, current) =>
        current === index ? { ...contact, contactNumber } : contact,
      ),
    }));
  };

  const setMain = (index: number) => {
    setForm((prev) => ({
      ...prev,
      contacts: prev.contacts.map((contact, current) => ({
        ...contact,
        isMain: current === index,
      })),
    }));
  };

  const removeContact = (index: number) => {
    setForm((prev) => {
      const next = prev.contacts.filter((_contact, current) => current !== index);
      if (next.length > 0 && !next.some((contact) => contact.isMain)) {
        next[0] = { ...next[0], isMain: true };
      }
      return { ...prev, contacts: next };
    });
  };

  const addContact = () => {
    setForm((prev) => ({
      ...prev,
      contacts: [
        ...prev.contacts,
        { contactNumber: "", isMain: prev.contacts.length === 0 },
      ],
    }));
  };

  const updateAddress = (index: number, patch: Partial<AddressForm>) => {
    setForm((prev) => ({
      ...prev,
      addresses: prev.addresses.map((address, current) =>
        current === index ? { ...address, ...patch } : address,
      ),
    }));
  };

  const setPrimaryAddress = (index: number) => {
    setForm((prev) => ({
      ...prev,
      addresses: prev.addresses.map((address, current) => ({
        ...address,
        isPrimary: current === index,
      })),
    }));
  };

  const removeAddress = (index: number) => {
    setForm((prev) => {
      const next = prev.addresses.filter((_address, current) => current !== index);
      if (next.length > 0 && !next.some((address) => address.isPrimary)) {
        next[0] = { ...next[0], isPrimary: true };
      }
      return { ...prev, addresses: next };
    });
  };

  const addAddress = () => {
    setForm((prev) => ({
      ...prev,
      addresses: [
        ...prev.addresses,
        {
          label: `Address ${prev.addresses.length + 1}`,
          line1: "",
          line2: "",
          city: "",
          region: "",
          postalCode: "",
          notes: "",
          isPrimary: prev.addresses.length === 0,
        },
      ],
    }));
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await saveCustomer({
        id: customer?.id,
        name: form.name,
        email: form.email,
        notes: form.notes,
        contacts: form.contacts.map((contact) => ({
          id: contact.id,
          contactNumber: contact.contactNumber,
          isMain: contact.isMain,
        })),
        addresses: form.addresses.map((address) => ({
          id: address.id,
          label: address.label,
          line1: address.line1,
          line2: address.line2,
          city: address.city,
          region: address.region,
          postalCode: address.postalCode,
          notes: address.notes,
          isPrimary: address.isPrimary,
        })),
      });
      notify(customer ? `${saved.name} updated.` : `${saved.name} added.`, "success");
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
      title={customer ? "Edit customer" : "Add customer"}
      error={error}
      busy={saving}
      maxWidth="md"
      actions={
        <>
          <Button onClick={onClose} color="inherit" disabled={saving}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? "Saving…" : customer ? "Save changes" : "Create customer"}
          </Button>
        </>
      }
    >
      <TextField
        label="Customer name"
        size="small"
        fullWidth
        required
        autoFocus
        value={form.name}
        onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
      />
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            label="Email (optional)"
            size="small"
            type="email"
            fullWidth
            value={form.email}
            onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            label="Profile notes"
            size="small"
            fullWidth
            value={form.notes}
            onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
            helperText="Preferences, handling instructions, etc."
          />
        </Grid>
      </Grid>

      <Stack spacing={1}>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
          <Typography variant="subtitle2">Contact numbers</Typography>
          <Button size="small" startIcon={<AddIcon />} onClick={addContact}>
            Add contact
          </Button>
        </Stack>

        {form.contacts.length === 0 ? (
          <Alert severity="info">
            This customer has no contacts. You can save now and add contact numbers later.
          </Alert>
        ) : (
          form.contacts.map((contact, index) => (
            <Stack
              key={contact.id ?? `new-${index}`}
              direction={{ xs: "column", sm: "row" }}
              spacing={1}
              sx={{ alignItems: { xs: "stretch", sm: "center" } }}
            >
              <TextField
                label={contact.isMain ? "Main contact" : "Contact number"}
                size="small"
                fullWidth
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={contact.contactNumber}
                onChange={(event) => updateContact(index, event.target.value)}
              />
              <Stack
                direction="row"
                spacing={1}
                sx={{ justifyContent: "flex-end", flexShrink: 0 }}
              >
                <IconButton
                  aria-label={contact.isMain ? "Main contact" : "Set as main contact"}
                  color={contact.isMain ? "primary" : "default"}
                  onClick={() => setMain(index)}
                >
                  {contact.isMain ? <StarIcon /> : <StarBorderIcon />}
                </IconButton>
                <IconButton
                  aria-label="Remove contact"
                  color="error"
                  onClick={() => removeContact(index)}
                >
                  <DeleteOutlineIcon />
                </IconButton>
              </Stack>
            </Stack>
          ))
        )}
        <Box>
          <Typography variant="caption" color="text.secondary">
            Exactly one contact is treated as the main number. Deleting the main contact promotes
            the first remaining contact.
          </Typography>
        </Box>
      </Stack>

      <Stack spacing={1}>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
          <Typography variant="subtitle2">Addresses</Typography>
          <Button size="small" startIcon={<AddIcon />} onClick={addAddress}>
            Add address
          </Button>
        </Stack>

        {form.addresses.length === 0 ? (
          <Alert severity="info">
            This customer has no addresses yet. Add one and mark it as the primary address.
          </Alert>
        ) : (
          form.addresses.map((address, index) => (
            <Box
              key={address.id ?? `new-address-${index}`}
              sx={{
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
                p: 1.5,
              }}
            >
              <Stack spacing={1.5}>
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  spacing={1}
                  sx={{ alignItems: { xs: "stretch", sm: "center" } }}
                >
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center", flex: 1 }}>
                    <Radio
                      checked={address.isPrimary}
                      onChange={() => setPrimaryAddress(index)}
                      size="small"
                    />
                    <TextField
                      label="Label"
                      size="small"
                      value={address.label}
                      onChange={(event) => updateAddress(index, { label: event.target.value })}
                      placeholder="Home, Office, Pickup"
                      sx={{ flex: 1, maxWidth: { sm: 260 } }}
                    />
                  </Stack>
                  <IconButton
                    aria-label="Remove address"
                    color="error"
                    onClick={() => removeAddress(index)}
                    sx={{ alignSelf: { xs: "flex-end", sm: "auto" } }}
                  >
                    <DeleteOutlineIcon />
                  </IconButton>
                </Stack>
                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 12 }}>
                    <TextField
                      label="Street address"
                      size="small"
                      fullWidth
                      value={address.line1}
                      onChange={(event) => updateAddress(index, { line1: event.target.value })}
                    />
                  </Grid>
                  <Grid size={{ xs: 12 }}>
                    <TextField
                      label="Apartment, suite, etc. (optional)"
                      size="small"
                      fullWidth
                      value={address.line2}
                      onChange={(event) => updateAddress(index, { line2: event.target.value })}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 5 }}>
                    <TextField
                      label="City"
                      size="small"
                      fullWidth
                      value={address.city}
                      onChange={(event) => updateAddress(index, { city: event.target.value })}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      label="Region / province"
                      size="small"
                      fullWidth
                      value={address.region}
                      onChange={(event) => updateAddress(index, { region: event.target.value })}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <TextField
                      label="Postal code"
                      size="small"
                      fullWidth
                      value={address.postalCode}
                      onChange={(event) => updateAddress(index, { postalCode: event.target.value })}
                    />
                  </Grid>
                  <Grid size={{ xs: 12 }}>
                    <TextField
                      label="Delivery notes (optional)"
                      size="small"
                      fullWidth
                      value={address.notes}
                      onChange={(event) => updateAddress(index, { notes: event.target.value })}
                    />
                  </Grid>
                </Grid>
              </Stack>
            </Box>
          ))
        )}
        <Box>
          <Typography variant="caption" color="text.secondary">
            A customer can have multiple addresses, but only one is selectable as the primary
            address.
          </Typography>
        </Box>
      </Stack>
    </FormDialog>
  );
}
