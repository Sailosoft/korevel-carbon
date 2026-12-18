"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { laundryDb } from "../../../db/database";
import type { Category } from "../../../db/types";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { FormDialog } from "../../../shared/components/FormDialog";
import { SectionCard } from "../../../shared/components/SectionCard";
import { useUiStore } from "../../../stores/uiStore";
import { archiveCategory, saveCategory } from "../services/categoriesService";

type CategoryForm = {
  id?: string;
  name: string;
  kind: Category["kind"];
  description: string;
  sortOrder: string;
  isActive: boolean;
};

export function CategoriesPanel() {
  const notify = useUiStore((state) => state.notify);
  const categories = useLiveQuery(async () => {
    const rows = await laundryDb.categories.toArray();
    return rows
      .filter((row) => row.deletedAt === null)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }, []);
  const [form, setForm] = useState<CategoryForm | null>(null);
  const [archiving, setArchiving] = useState<Category | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!form || saving) return;
    setSaving(true);
    setError(null);
    try {
      await saveCategory({
        id: form.id,
        name: form.name,
        kind: form.kind,
        description: form.description,
        sortOrder: Number(form.sortOrder) || 0,
        isActive: form.isActive,
      });
      notify(form.id ? "Category updated." : "Category added.", "success");
      setForm(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
        <Button
          variant="contained"
          size="small"
          startIcon={<AddIcon />}
          onClick={() =>
            setForm({
              name: "",
              kind: "Service",
              description: "",
              sortOrder: String(categories?.length ?? 0),
              isActive: true,
            })
          }
        >
          Add category
        </Button>
      </Stack>
      <SectionCard sx={{ p: 0, overflow: "hidden" }}>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Category</TableCell>
                <TableCell>Applies to</TableCell>
                <TableCell>Order</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(categories ?? []).map((category) => (
                <TableRow key={category.id}>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{category.name}</Typography>
                    {category.description ? (
                      <Typography variant="caption" color="text.secondary">{category.description}</Typography>
                    ) : null}
                  </TableCell>
                  <TableCell><Chip size="small" variant="outlined" label={category.kind} /></TableCell>
                  <TableCell>{category.sortOrder}</TableCell>
                  <TableCell>{category.isActive ? "Active" : "Inactive"}</TableCell>
                  <TableCell align="right">
                    <Button
                      size="small"
                      startIcon={<EditOutlinedIcon />}
                      onClick={() =>
                        setForm({
                          id: category.id,
                          name: category.name,
                          kind: category.kind,
                          description: category.description,
                          sortOrder: String(category.sortOrder),
                          isActive: category.isActive,
                        })
                      }
                    >
                      Edit
                    </Button>
                    <Button size="small" color="error" startIcon={<DeleteOutlineIcon />} onClick={() => setArchiving(category)}>
                      Archive
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {categories && categories.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5}>
                    <Typography variant="body2" color="text.secondary">No categories yet.</Typography>
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </TableContainer>
      </SectionCard>

      <FormDialog
        open={form !== null}
        onClose={() => setForm(null)}
        title={form?.id ? "Edit category" : "Add category"}
        error={error}
        busy={saving}
        confirmLabel="Save category"
        onConfirm={handleSave}
        maxWidth="xs"
      >
        {form ? (
          <Stack spacing={2}>
            <TextField label="Name" size="small" fullWidth value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <FormControl fullWidth size="small">
              <InputLabel id="category-kind-label">Applies to</InputLabel>
              <Select labelId="category-kind-label" label="Applies to" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as Category["kind"] })}>
                <MenuItem value="Service">Services</MenuItem>
                <MenuItem value="Item">Items</MenuItem>
                <MenuItem value="Both">Both</MenuItem>
              </Select>
            </FormControl>
            <TextField label="Description" size="small" fullWidth value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <TextField label="Sort order" size="small" fullWidth value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} slotProps={{ htmlInput: { inputMode: "numeric" } }} />
            <FormControlLabel control={<Switch checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />} label="Active" />
          </Stack>
        ) : null}
      </FormDialog>

      <ConfirmDialog
        open={archiving !== null}
        onClose={() => setArchiving(null)}
        title="Archive category"
        description={`Archive ${archiving?.name ?? "this category"}? Catalog records keep existing but become uncategorized when the category is removed.`}
        confirmLabel="Archive category"
        onConfirm={async () => {
          if (!archiving) return;
          await archiveCategory(archiving.id);
          notify("Category archived.", "success");
        }}
      />
    </>
  );
}
