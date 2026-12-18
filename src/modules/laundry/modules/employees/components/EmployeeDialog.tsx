"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import FormControlLabel from "@mui/material/FormControlLabel";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { Employee, User } from "../../../db/types";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { saveEmployee } from "../services/employeeService";

type FormState = {
  name: string;
  role: string;
  phone: string;
  isActive: boolean;
};

function buildForm(employee: Employee | null): FormState {
  if (employee) {
    return {
      name: employee.name,
      role: employee.role ?? "",
      phone: employee.phone ?? "",
      isActive: employee.isActive,
    };
  }
  return { name: "", role: "", phone: "", isActive: true };
}

type EmployeeDialogProps = {
  open: boolean;
  employee: Employee | null;
  linkedUser: User | null;
  onClose: () => void;
};

export function EmployeeDialog({
  open,
  employee,
  linkedUser,
  onClose,
}: EmployeeDialogProps) {
  const notify = useUiStore((state) => state.notify);
  const [form, setForm] = useState<FormState>(() => buildForm(employee));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const employeeId = employee?.id ?? null;
  const [previous, setPrevious] = useState({ open, employeeId });
  if (previous.open !== open || previous.employeeId !== employeeId) {
    setPrevious({ open, employeeId });
    if (open) {
      setForm(buildForm(employee));
      setError(null);
    }
  }

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await saveEmployee({
        id: employee?.id,
        name: form.name,
        role: form.role,
        phone: form.phone,
        isActive: form.isActive,
      });
      notify(employee ? `${saved.name} updated.` : `${saved.name} added.`, "success");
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
      title={employee ? "Edit employee" : "Add employee"}
      error={error}
      busy={saving}
      actions={
        <>
          <Button onClick={onClose} color="inherit" disabled={saving}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? "Saving…" : employee ? "Save changes" : "Create employee"}
          </Button>
        </>
      }
    >
      <Stack spacing={2}>
        <TextField
          label="Full name"
          size="small"
          fullWidth
          required
          autoFocus
          value={form.name}
          onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
        />
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
          <TextField
            label="Role / position"
            size="small"
            fullWidth
            value={form.role}
            onChange={(event) => setForm((prev) => ({ ...prev, role: event.target.value }))}
            placeholder="Washer, Presser, Driver"
          />
          <TextField
            label="Phone"
            size="small"
            fullWidth
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={form.phone}
            onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))}
          />
        </Stack>
        <FormControlLabel
          control={
            <Switch
              checked={form.isActive}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, isActive: event.target.checked }))
              }
            />
          }
          label="Active and assignable"
        />
        {employee ? (
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 1,
              flexWrap: "wrap",
              px: 1.5,
              py: 1,
              borderRadius: 1,
              bgcolor: "action.hover",
            }}
          >
            <Typography variant="body2" color="text.secondary">
              {linkedUser
                ? `Linked login: @${linkedUser.username} (${linkedUser.displayName})${
                    linkedUser.isActive ? "" : " — inactive"
                  }`
                : "No login linked."}
            </Typography>
            <Button
              component={Link}
              href={"/modules/laundry/users" as Route}
              size="small"
              color="inherit"
            >
              Manage users
            </Button>
          </Box>
        ) : null}
      </Stack>
    </FormDialog>
  );
}
