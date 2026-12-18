"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import Grid from "@mui/material/Grid";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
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
import type { Expense } from "../../../db/types";
import { downloadCsv, moneyValue } from "../../../lib/csv";
import { formatDateTime } from "../../../lib/format";
import { formatMoney, formatMoneyInput, parseMoneyToMinor } from "../../../lib/money";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { FormDialog } from "../../../shared/components/FormDialog";
import { PageHeader } from "../../../shared/components/PageHeader";
import { RequirePermission } from "../../../shared/components/RequirePermission";
import { SectionCard } from "../../../shared/components/SectionCard";
import { StatCard } from "../../../shared/components/StatCard";
import { useUiStore } from "../../../stores/uiStore";
import { usePermission } from "../../auth/hooks/useAuth";
import { deleteExpense, saveExpense } from "../services/financeService";

const CATEGORIES = ["Supplies", "Utilities", "Rent", "Salaries", "Maintenance", "Transport", "Other"];
const METHODS: Expense["method"][] = ["Cash", "Card", "BankTransfer", "EWallet"];

type ExpenseForm = {
  id?: string;
  expenseAt: string;
  category: string;
  description: string;
  amount: string;
  method: Expense["method"];
  reference: string;
  vendor: string;
  notes: string;
};

function todayInput(): string {
  return new Date().toISOString().slice(0, 10);
}

export function ExpensesPage() {
  const notify = useUiStore((state) => state.notify);
  const canManage = usePermission("finance.expenses");
  const canExport = usePermission("reports.export");
  const [form, setForm] = useState<ExpenseForm | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");

  const expenses = useLiveQuery(async () => {
    const rows = await laundryDb.expenses.toArray();
    return rows
      .filter((expense) => expense.deletedAt === null)
      .sort((a, b) => b.expenseAt.localeCompare(a.expenseAt));
  }, []);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (expenses ?? []).filter((expense) => {
      if (categoryFilter && expense.category !== categoryFilter) return false;
      if (methodFilter && expense.method !== methodFilter) return false;
      if (!needle) return true;
      return [expense.description, expense.vendor, expense.reference, expense.notes, expense.category]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [expenses, search, categoryFilter, methodFilter]);

  const totals = useMemo(() => {
    const now = new Date();
    const total = filtered.reduce((sum, expense) => sum + expense.amountMinor, 0);
    const cash = filtered.filter((expense) => expense.method === "Cash").reduce((sum, expense) => sum + expense.amountMinor, 0);
    const month = filtered
      .filter((expense) => {
        const date = new Date(expense.expenseAt);
        return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
      })
      .reduce((sum, expense) => sum + expense.amountMinor, 0);
    return { total, cash, month };
  }, [filtered]);

  const handleSave = async () => {
    if (!form || saving) return;
    setSaving(true);
    setError(null);
    try {
      await saveExpense({
        id: form.id,
        expenseAt: form.expenseAt ? new Date(`${form.expenseAt}T12:00:00`).toISOString() : new Date().toISOString(),
        category: form.category,
        description: form.description,
        amountMinor: parseMoneyToMinor(form.amount, "Expense amount"),
        method: form.method,
        reference: form.reference,
        vendor: form.vendor,
        notes: form.notes,
      });
      notify(form.id ? "Expense updated." : "Expense recorded.", "success");
      setForm(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  const exportCsv = () => {
    downloadCsv(
      "expenses",
      ["Date", "Category", "Description", "Vendor", "Method", "Reference", "Amount (PHP)", "Recorded by", "Notes"],
      filtered.map((expense) => [
        expense.expenseAt,
        expense.category,
        expense.description,
        expense.vendor,
        expense.method,
        expense.reference,
        moneyValue(expense.amountMinor),
        expense.createdByActorName,
        expense.notes,
      ]),
    );
  };

  return (
    <RequirePermission permission="finance.expenses">
      <Stack spacing={{ xs: 2, sm: 3 }}>
        <PageHeader
          title="Expenses"
          subtitle="Track operating costs; cash expenses are included in cash drawer expected totals."
          actions={
            <>
              {canExport ? (
                <Button variant="outlined" startIcon={<FileDownloadOutlinedIcon />} onClick={exportCsv}>
                  Export CSV
                </Button>
              ) : null}
              {canManage ? (
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() =>
                    setForm({
                      expenseAt: todayInput(),
                      category: "Supplies",
                      description: "",
                      amount: "",
                      method: "Cash",
                      reference: "",
                      vendor: "",
                      notes: "",
                    })
                  }
                >
                  Add expense
                </Button>
              ) : null}
            </>
          }
        />
        <Grid container spacing={{ xs: 2, sm: 3 }}>
          <Grid size={{ xs: 12, sm: 4 }}><StatCard label="Filtered expenses" value={formatMoney(totals.total)} hint={`${filtered.length} record(s)`} accent="#b45309" /></Grid>
          <Grid size={{ xs: 12, sm: 4 }}><StatCard label="This month" value={formatMoney(totals.month)} hint="Current calendar month" accent="#0369a1" /></Grid>
          <Grid size={{ xs: 12, sm: 4 }}><StatCard label="Cash expenses" value={formatMoney(totals.cash)} hint="Affects cash drawer" accent="#0f766e" /></Grid>
        </Grid>
        <Stack direction={{ xs: "column", md: "row" }} spacing={1.5}>
          <TextField label="Search expenses" size="small" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ flex: 1 }} />
          <FormControl size="small" sx={{ minWidth: 160 }}>
            <InputLabel id="expense-cat-filter">Category</InputLabel>
            <Select labelId="expense-cat-filter" label="Category" value={categoryFilter} onChange={(e) => setCategoryFilter(String(e.target.value))}>
              <MenuItem value="">All categories</MenuItem>
              {CATEGORIES.map((category) => <MenuItem key={category} value={category}>{category}</MenuItem>)}
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 160 }}>
            <InputLabel id="expense-method-filter">Method</InputLabel>
            <Select labelId="expense-method-filter" label="Method" value={methodFilter} onChange={(e) => setMethodFilter(String(e.target.value))}>
              <MenuItem value="">All methods</MenuItem>
              {METHODS.map((method) => <MenuItem key={method} value={method}>{method}</MenuItem>)}
            </Select>
          </FormControl>
        </Stack>
        <SectionCard sx={{ p: 0, overflow: "hidden" }}>
          <TableContainer sx={{ maxHeight: 560 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>Date</TableCell>
                  <TableCell>Description</TableCell>
                  <TableCell>Category</TableCell>
                  <TableCell>Method</TableCell>
                  <TableCell align="right">Amount</TableCell>
                  <TableCell>Recorded by</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map((expense) => (
                  <TableRow key={expense.id}>
                    <TableCell>{expense.expenseAt.slice(0, 10)}</TableCell>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{expense.description}</Typography>
                      <Typography variant="caption" color="text.secondary">{[expense.vendor, expense.reference].filter(Boolean).join(" · ")}</Typography>
                    </TableCell>
                    <TableCell>{expense.category}</TableCell>
                    <TableCell>{expense.method}</TableCell>
                    <TableCell align="right">{formatMoney(expense.amountMinor)}</TableCell>
                    <TableCell>{expense.createdByActorName}</TableCell>
                    <TableCell align="right">
                      {canManage ? (
                        <>
                          <Button
                            size="small"
                            startIcon={<EditOutlinedIcon />}
                            onClick={() =>
                              setForm({
                                id: expense.id,
                                expenseAt: expense.expenseAt.slice(0, 10),
                                category: expense.category,
                                description: expense.description,
                                amount: formatMoneyInput(expense.amountMinor),
                                method: expense.method,
                                reference: expense.reference,
                                vendor: expense.vendor,
                                notes: expense.notes,
                              })
                            }
                          >
                            Edit
                          </Button>
                          <Button size="small" color="error" startIcon={<DeleteOutlineIcon />} onClick={() => setDeleting(expense)}>Delete</Button>
                        </>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
                {expenses && filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={7}><Typography variant="body2" color="text.secondary">No expenses match these filters.</Typography></TableCell></TableRow>
                ) : null}
              </TableBody>
            </Table>
          </TableContainer>
        </SectionCard>

        <FormDialog open={form !== null} onClose={() => setForm(null)} title={form?.id ? "Edit expense" : "Add expense"} error={error} busy={saving} confirmLabel="Save expense" onConfirm={handleSave} maxWidth="sm">
          {form ? (
            <Stack spacing={2}>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField label="Date" type="date" size="small" fullWidth value={form.expenseAt} onChange={(e) => setForm({ ...form, expenseAt: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
                <FormControl fullWidth size="small">
                  <InputLabel id="expense-form-category">Category</InputLabel>
                  <Select labelId="expense-form-category" label="Category" value={form.category} onChange={(e) => setForm({ ...form, category: String(e.target.value) })}>
                    {CATEGORIES.map((category) => <MenuItem key={category} value={category}>{category}</MenuItem>)}
                  </Select>
                </FormControl>
              </Stack>
              <TextField label="Description" size="small" fullWidth value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField label="Amount (PHP)" size="small" fullWidth value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} slotProps={{ htmlInput: { inputMode: "decimal" } }} />
                <FormControl fullWidth size="small">
                  <InputLabel id="expense-form-method">Method</InputLabel>
                  <Select labelId="expense-form-method" label="Method" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value as Expense["method"] })}>
                    {METHODS.map((method) => <MenuItem key={method} value={method}>{method}</MenuItem>)}
                  </Select>
                </FormControl>
              </Stack>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField label="Vendor" size="small" fullWidth value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} />
                <TextField label="Reference" size="small" fullWidth value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
              </Stack>
              <TextField label="Notes" size="small" fullWidth multiline minRows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Stack>
          ) : null}
        </FormDialog>
        <ConfirmDialog
          open={deleting !== null}
          onClose={() => setDeleting(null)}
          title="Delete expense"
          description={`Delete ${deleting?.description ?? "this expense"}? It moves to Trash and is excluded from cash drawer totals immediately.`}
          confirmLabel="Delete expense"
          onConfirm={async () => {
            if (!deleting) return;
            await deleteExpense(deleting.id);
            notify("Expense moved to trash.", "success");
          }}
        />
        <Typography variant="caption" color="text.secondary">Last updated {formatDateTime(new Date().toISOString())}</Typography>
      </Stack>
    </RequirePermission>
  );
}
