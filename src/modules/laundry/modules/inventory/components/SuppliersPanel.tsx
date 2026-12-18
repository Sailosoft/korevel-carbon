"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { laundryDb } from "../../../db/database";
import type { Supplier } from "../../../db/types";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { FormDialog } from "../../../shared/components/FormDialog";
import { SectionCard } from "../../../shared/components/SectionCard";
import { useUiStore } from "../../../stores/uiStore";
import { archiveSupplier, saveSupplier } from "../services/purchasingService";

type SupplierForm = {
  id?: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  isActive: boolean;
};

export function SuppliersPanel() {
  const notify = useUiStore((state) => state.notify);
  const suppliers = useLiveQuery(async () => {
    const rows = await laundryDb.suppliers.toArray();
    return rows.filter((row) => row.deletedAt === null).sort((a, b) => a.name.localeCompare(b.name));
  }, []);
  const [form, setForm] = useState<SupplierForm | null>(null);
  const [archiving, setArchiving] = useState<Supplier | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!form || saving) return;
    setSaving(true);
    setError(null);
    try {
      await saveSupplier({
        id: form.id,
        name: form.name,
        contactPerson: form.contactPerson,
        phone: form.phone,
        email: form.email,
        address: form.address,
        notes: form.notes,
        isActive: form.isActive,
      });
      notify(form.id ? "Supplier updated." : "Supplier added.", "success");
      setForm(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
        <Typography variant="body2" color="text.secondary">{suppliers?.length ?? 0} supplier(s)</Typography>
        <Button
          size="small"
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => setForm({ name: "", contactPerson: "", phone: "", email: "", address: "", notes: "", isActive: true })}
        >
          Add supplier
        </Button>
      </Stack>
      <SectionCard sx={{ p: 0, overflow: "hidden" }}>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Supplier</TableCell>
                <TableCell>Contact</TableCell>
                <TableCell>Email / phone</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(suppliers ?? []).map((supplier) => (
                <TableRow key={supplier.id}>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{supplier.name}</Typography>
                    <Typography variant="caption" color="text.secondary">{supplier.address || "—"}</Typography>
                  </TableCell>
                  <TableCell>{supplier.contactPerson || "—"}</TableCell>
                  <TableCell>
                    <Typography variant="body2">{supplier.email || "—"}</Typography>
                    <Typography variant="caption" color="text.secondary">{supplier.phone || ""}</Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Button size="small" startIcon={<EditOutlinedIcon />} onClick={() => setForm({ id: supplier.id, name: supplier.name, contactPerson: supplier.contactPerson, phone: supplier.phone, email: supplier.email, address: supplier.address, notes: supplier.notes, isActive: supplier.isActive })}>Edit</Button>
                    <Button size="small" color="error" startIcon={<DeleteOutlineIcon />} onClick={() => setArchiving(supplier)}>Archive</Button>
                  </TableCell>
                </TableRow>
              ))}
              {suppliers && suppliers.length === 0 ? (
                <TableRow><TableCell colSpan={4}><Typography variant="body2" color="text.secondary">No suppliers yet.</Typography></TableCell></TableRow>
              ) : null}
            </TableBody>
          </Table>
        </TableContainer>
      </SectionCard>

      <FormDialog open={form !== null} onClose={() => setForm(null)} title={form?.id ? "Edit supplier" : "Add supplier"} error={error} busy={saving} confirmLabel="Save supplier" onConfirm={handleSave} maxWidth="sm">
        {form ? (
          <Stack spacing={2}>
            <TextField label="Supplier name" size="small" fullWidth value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField label="Contact person" size="small" fullWidth value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
              <TextField label="Phone" size="small" fullWidth value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Stack>
            <TextField label="Email" size="small" fullWidth value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <TextField label="Address" size="small" fullWidth value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <TextField label="Notes" size="small" fullWidth multiline minRows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Stack>
        ) : null}
      </FormDialog>
      <ConfirmDialog
        open={archiving !== null}
        onClose={() => setArchiving(null)}
        title="Archive supplier"
        description={`Archive ${archiving?.name ?? "this supplier"}? Existing purchase orders keep their history.`}
        confirmLabel="Archive"
        onConfirm={async () => {
          if (!archiving) return;
          await archiveSupplier(archiving.id);
          notify("Supplier archived.", "success");
        }}
      />
    </>
  );
}
