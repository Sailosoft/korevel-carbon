"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import AddIcon from "@mui/icons-material/Add";
import Autocomplete from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import FormControl from "@mui/material/FormControl";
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
import type { Item, StockCount } from "../../../db/types";
import { formatDate } from "../../../lib/format";
import { FormDialog } from "../../../shared/components/FormDialog";
import { SectionCard } from "../../../shared/components/SectionCard";
import { useUiStore } from "../../../stores/uiStore";
import {
  cancelStockCount,
  createStockCount,
  postStockCount,
  saveStockCountLine,
} from "../services/purchasingService";

type CreateForm = {
  scope: StockCount["scope"];
  categoryId: string;
  itemIds: string[];
  notes: string;
};

type EditorState = {
  count: StockCount;
  itemsById: Map<string, Item>;
  lines: {
    id: string;
    itemId: string;
    systemQuantity: number;
    countedQuantity: number | null;
    variance: number;
    note: string;
  }[];
};

export function StockCountsPanel() {
  const notify = useUiStore((state) => state.notify);
  const [create, setCreate] = useState<CreateForm | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const data = useLiveQuery(async () => {
    const [stockCounts, stockCountLines, items, categories] = await Promise.all([
      laundryDb.stockCounts.toArray(),
      laundryDb.stockCountLines.toArray(),
      laundryDb.items.toArray(),
      laundryDb.categories.toArray(),
    ]);
    return {
      counts: stockCounts.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      lines: stockCountLines,
      items: items.filter((item) => item.deletedAt === null).sort((a, b) => a.name.localeCompare(b.name)),
      categories: categories.filter((category) => category.deletedAt === null),
    };
  }, []);

  const openEditor = (count: StockCount) => {
    if (!data) return;
    const lines = data.lines.filter((line) => line.stockCountId === count.id);
    const itemsById = new Map(data.items.map((item) => [item.id, item]));
    const quantities: Record<string, string> = {};
    for (const line of lines) {
      quantities[line.id] = line.countedQuantity === null ? "" : String(line.countedQuantity);
    }
    setCounts(quantities);
    setEditor({ count, itemsById, lines });
    setError(null);
  };

  const persistEditor = async (state: EditorState): Promise<void> => {
    for (const line of state.lines) {
      const raw = counts[line.id] ?? "";
      const parsed = raw.trim() === "" ? null : Number(raw);
      if (parsed !== null && (!Number.isFinite(parsed) || parsed < 0)) {
        throw new Error("Counted quantities must be zero or greater.");
      }
      await saveStockCountLine({
        ...line,
        stockCountId: state.count.id,
        countedQuantity: parsed,
        note: line.note,
      });
    }
  };

  const handleCreate = async () => {
    if (!create || saving) return;
    setSaving(true);
    setError(null);
    try {
      await createStockCount({
        scope: create.scope,
        categoryId: create.scope === "Category" ? create.categoryId || null : null,
        itemIds: create.scope === "Selected" ? create.itemIds : undefined,
        notes: create.notes,
      });
      notify("Cycle count created.", "success");
      setCreate(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCount = async (post: boolean) => {
    if (!editor || saving) return;
    setSaving(true);
    setError(null);
    try {
      await persistEditor(editor);
      if (post) {
        const updated = await postStockCount(editor.count.id);
        notify(`${updated.countNumber} posted.`, "success");
      } else {
        notify(`${editor.count.countNumber} saved.`, "success");
      }
      setEditor(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
        <Typography variant="body2" color="text.secondary">{data?.counts.length ?? 0} cycle count(s)</Typography>
        <Button size="small" variant="contained" startIcon={<AddIcon />} onClick={() => setCreate({ scope: "All", categoryId: "", itemIds: [], notes: "" })}>
          New cycle count
        </Button>
      </Stack>
      <SectionCard sx={{ p: 0, overflow: "hidden" }}>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Count</TableCell>
                <TableCell>Scope</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Started / posted</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(data?.counts ?? []).map((count) => {
                const lines = data?.lines.filter((line) => line.stockCountId === count.id) ?? [];
                return (
                  <TableRow key={count.id}>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{count.countNumber}</Typography>
                      <Typography variant="caption" color="text.secondary">{lines.length} item(s)</Typography>
                    </TableCell>
                    <TableCell>{count.scope}</TableCell>
                    <TableCell><Chip size="small" variant="outlined" label={count.status} color={count.status === "Posted" ? "success" : count.status === "Cancelled" ? "default" : "warning"} /></TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary">
                        {formatDate(count.startedAt)}
                        {count.postedAt ? ` · posted ${formatDate(count.postedAt)} by ${count.postedByActorName ?? "—"}` : ""}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      {count.status === "Draft" || count.status === "Counting" ? (
                        <>
                          <Button size="small" onClick={() => openEditor(count)}>Open count</Button>
                          <Button
                            size="small"
                            color="error"
                            onClick={async () => {
                              try {
                                await cancelStockCount(count.id);
                                notify("Cycle count cancelled.", "success");
                              } catch (cause) {
                                notify(cause instanceof Error ? cause.message : String(cause), "error");
                              }
                            }}
                          >
                            Cancel
                          </Button>
                        </>
                      ) : (
                        <Button size="small" onClick={() => openEditor(count)}>View</Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
              {data && data.counts.length === 0 ? (
                <TableRow><TableCell colSpan={5}><Typography variant="body2" color="text.secondary">No cycle counts yet.</Typography></TableCell></TableRow>
              ) : null}
            </TableBody>
          </Table>
        </TableContainer>
      </SectionCard>

      <FormDialog open={create !== null} onClose={() => setCreate(null)} title="New cycle count" error={error} busy={saving} confirmLabel="Create count sheet" onConfirm={handleCreate} maxWidth="sm">
        {create ? (
          <Stack spacing={2}>
            <FormControl fullWidth size="small">
              <InputLabel id="count-scope-label">Scope</InputLabel>
              <Select labelId="count-scope-label" label="Scope" value={create.scope} onChange={(e) => setCreate({ ...create, scope: e.target.value as StockCount["scope"] })}>
                <MenuItem value="All">All active items</MenuItem>
                <MenuItem value="Category">Category</MenuItem>
                <MenuItem value="Selected">Selected items</MenuItem>
              </Select>
            </FormControl>
            {create.scope === "Category" ? (
              <FormControl fullWidth size="small">
                <InputLabel id="count-category-label">Category</InputLabel>
                <Select labelId="count-category-label" label="Category" value={create.categoryId} onChange={(e) => setCreate({ ...create, categoryId: String(e.target.value) })}>
                  {(data?.categories ?? []).map((category) => (
                    <MenuItem key={category.id} value={category.id}>{category.name}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            ) : null}
            {create.scope === "Selected" ? (
              <Autocomplete
                multiple
                options={data?.items ?? []}
                value={(data?.items ?? []).filter((item) => create.itemIds.includes(item.id))}
                onChange={(_e, value) => setCreate({ ...create, itemIds: value.map((item) => item.id) })}
                getOptionLabel={(option) => option.name}
                isOptionEqualToValue={(option, value) => option.id === value.id}
                renderInput={(params) => <TextField {...params} label="Items" size="small" />}
              />
            ) : null}
            <TextField label="Notes" size="small" fullWidth value={create.notes} onChange={(e) => setCreate({ ...create, notes: e.target.value })} />
          </Stack>
        ) : null}
      </FormDialog>

      <FormDialog
        open={editor !== null}
        onClose={() => setEditor(null)}
        title={editor ? `${editor.count.countNumber} · ${editor.count.status}` : "Cycle count"}
        description={editor?.count.status === "Posted" ? "Posted counts are read-only." : "Enter counted quantities for every item. Posting adjusts stock for variances."}
        error={error}
        busy={saving}
        actions={
          editor?.count.status === "Posted" || editor?.count.status === "Cancelled" ? (
            <Button onClick={() => setEditor(null)} variant="contained">Close</Button>
          ) : (
            <>
              <Button onClick={() => setEditor(null)} color="inherit" disabled={saving}>Cancel</Button>
              <Button onClick={() => void handleSaveCount(false)} disabled={saving}>Save draft</Button>
              <Button variant="contained" onClick={() => void handleSaveCount(true)} disabled={saving}>Save &amp; post</Button>
            </>
          )
        }
        maxWidth="md"
      >
        {editor ? (
          <TableContainer sx={{ maxHeight: 420 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>Item</TableCell>
                  <TableCell align="right">System</TableCell>
                  <TableCell align="right">Counted</TableCell>
                  <TableCell align="right">Variance</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {editor.lines.map((line) => {
                  const item = editor.itemsById.get(line.itemId);
                  const raw = counts[line.id] ?? "";
                  const parsed = raw.trim() === "" ? null : Number(raw);
                  const variance = parsed !== null && Number.isFinite(parsed) ? parsed - line.systemQuantity : null;
                  const readonly = editor.count.status === "Posted" || editor.count.status === "Cancelled";
                  return (
                    <TableRow key={line.id}>
                      <TableCell>
                        <Typography variant="body2">{item?.name ?? "Deleted item"}</Typography>
                        <Typography variant="caption" color="text.secondary">{item?.sku ?? ""}</Typography>
                      </TableCell>
                      <TableCell align="right">{line.systemQuantity}</TableCell>
                      <TableCell align="right">
                        <TextField
                          size="small"
                          value={raw}
                          disabled={readonly}
                          onChange={(e) => setCounts({ ...counts, [line.id]: e.target.value })}
                          sx={{ width: 100 }}
                          slotProps={{ htmlInput: { inputMode: "decimal" } }}
                        />
                      </TableCell>
                      <TableCell align="right">
                        {variance === null ? "—" : <Chip size="small" label={variance > 0 ? `+${variance}` : variance} color={variance === 0 ? "success" : "warning"} variant="outlined" />}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        ) : null}
      </FormDialog>
    </>
  );
}
