"use client";

import { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import StarIcon from "@mui/icons-material/Star";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import type { Customer, CustomerContact } from "../../../db/types";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { saveCustomer } from "../services/customerService";

type ContactForm = {
  id?: string;
  contactNumber: string;
  isMain: boolean;
};

type FormState = {
  name: string;
  contacts: ContactForm[];
};

function buildForm(customer: Customer | null, contacts: CustomerContact[]): FormState {
  if (customer) {
    return {
      name: customer.name,
      contacts: contacts.map((contact) => ({
        id: contact.id,
        contactNumber: contact.contactNumber,
        isMain: contact.isMain,
      })),
    };
  }
  return { name: "", contacts: [] };
}

type CustomerDialogProps = {
  open: boolean;
  customer: Customer | null;
  contacts: CustomerContact[];
  onClose: () => void;
};

export function CustomerDialog({ open, customer, contacts, onClose }: CustomerDialogProps) {
  const notify = useUiStore((state) => state.notify);
  const [form, setForm] = useState<FormState>(() => buildForm(customer, contacts));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const customerId = customer?.id ?? null;
  const [previous, setPrevious] = useState({ open, customerId });
  if (previous.open !== open || previous.customerId !== customerId) {
    setPrevious({ open, customerId });
    if (open) {
      setForm(buildForm(customer, contacts));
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

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await saveCustomer({
        id: customer?.id,
        name: form.name,
        contacts: form.contacts.map((contact) => ({
          id: contact.id,
          contactNumber: contact.contactNumber,
          isMain: contact.isMain,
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
            <Stack key={contact.id ?? `new-${index}`} direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <TextField
                label={contact.isMain ? "Main contact" : "Contact number"}
                size="small"
                fullWidth
                value={contact.contactNumber}
                onChange={(event) => updateContact(index, event.target.value)}
              />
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
          ))
        )}
        <Box>
          <Typography variant="caption" color="text.secondary">
            Exactly one contact is treated as the main number. Deleting the main contact promotes
            the first remaining contact.
          </Typography>
        </Box>
      </Stack>
    </FormDialog>
  );
}
