"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import AddIcon from "@mui/icons-material/Add";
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
import type { PurchaseOrder, PurchaseOrderLine } from "../../../db/types";
import { formatDate } from "../../../lib/format";
import { formatMoney, formatMoneyInput, parseMoneyToMinor } from "../../../lib/money";
import { FormDialog } from "../../../shared/components/FormDialog";
import { SectionCard } from "../../../shared/components/SectionCard";
import { useUiStore } from "../../../stores/uiStore";
import type { StockRow } from "../types";
import {
  cancelPurchaseOrder,
  markPurchaseOrderOrdered,
  receivePurchaseOrder,
  savePurchaseOrder,
} from "../services/purchasingService";

type LineForm = { itemId: string; quantity: string; unitCost: string };

type PoForm = {
  id?: string;
  supplierId: string;
  expectedAt: string;
  notes: string;
  lines: LineForm[];
};

type ReceiveForm = {
  order: PurchaseOrder;
  lines: PurchaseOrderLine[];
  quantities: Record<string, string>;
};

export function PurchasingPanel({ stockRows }: { stockRows: StockRow[] }) {
  const notify = useUiStore((state) => state.notify);
  const [poForm, setPoForm] = useState<PoForm | null>(null);
  const [receive, setReceive] = useState<ReceiveForm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const data = useLiveQuery(async () => {
    const [orders, lines, suppliers, items] = await Promise.all([
      laundryDb.purchaseOrders.toArray(),
      laundryDb.purchaseOrderLines.toArray(),
      laundryDb.suppliers.toArray(),
      laundryDb.items.toArray(),
    ]);
    return {
      orders: orders.filter((order) => order.deletedAt === null).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      linesByPo: new Map<string, PurchaseOrderLine[]>(
        lines.reduce((map, line) => {
          const list = map.get(line.purchaseOrderId) ?? [];
          list.push(line);
          map.set(line.purchaseOrderId, list);
          return map;
        }, new Map<string, PurchaseOrderLine[]>()),
      ),
      suppliers: suppliers.filter((supplier) => supplier.deletedAt === null && supplier.isActive),
      items: items.filter((item) => item.deletedAt === null).sort((a, b) => a.name.localeCompare(b.name)),
    };
  }, []);

  const lowSuggestions = useMemo(() => stockRows.filter((row) => row.low), [stockRows]);

  const openNew = (prefill?: StockRow[]) => {
    const suppliers = data?.suppliers ?? [];
    const first = prefill?.[0]?.item;
    const supplierId = first?.defaultSupplierId ?? suppliers[0]?.id ?? "";
    setPoForm({
      supplierId,
      expectedAt: "",
      notes: "",
      lines:
        prefill && prefill.length > 0
          ? prefill.map((row) => ({
              itemId: row.item.id,
              quantity: String(row.suggestedQty ?? 1),
              unitCost: formatMoneyInput(row.item.cost ?? 0),
            }))
          : [{ itemId: "", quantity: "1", unitCost: "0.00" }],
    });
    setError(null);
  };

  const openEdit = (po: PurchaseOrder) => {
    const lines = data?.linesByPo.get(po.id) ?? [];
    setPoForm({
      id: po.id,
      supplierId: po.supplierId,
      expectedAt: po.expectedAt ? po.expectedAt.slice(0, 10) : "",
      notes: po.notes,
      lines: lines.map((line) => ({
        itemId: line.itemId,
        quantity: String(line.quantity),
        unitCost: formatMoneyInput(line.unitCost),
      })),
    });
    setError(null);
  };

  const handleSavePo = async () => {
    if (!poForm || saving) return;
    setSaving(true);
    setError(null);
    try {
      if (poForm.supplierId === "") throw new Error("Select a supplier.");
      const lines = poForm.lines
        .filter((line) => line.itemId !== "")
        .map((line) => {
          const quantity = Number(line.quantity);
          if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Quantities must be greater than zero.");
          return {
            itemId: line.itemId,
            quantity,
            unitCost: parseMoneyToMinor(line.unitCost, "Unit cost"),
          };
        });
      if (lines.length === 0) throw new Error("Add at least one line.");
      const saved = await savePurchaseOrder({
        id: poForm.id,
        supplierId: poForm.supplierId,
        expectedAt: poForm.expectedAt ? new Date(`${poForm.expectedAt}T00:00:00`).toISOString() : null,
        notes: poForm.notes,
        lines,
      });
      notify(`${saved.order.poNumber} saved.`, "success");
      setPoForm(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  const handleReceive = async () => {
    if (!receive || saving) return;
    setSaving(true);
    setError(null);
    try {
      const receipts = receive.lines
        .map((line) => ({
          lineId: line.id,
          quantity: Number(receive.quantities[line.id] ?? 0),
        }))
        .filter((entry) => Number.isFinite(entry.quantity) && entry.quantity > 0);
      if (receipts.length === 0) throw new Error("Enter received quantities.");
      const updated = await receivePurchaseOrder(receive.order.id, receipts);
      notify(`${updated.poNumber} marked ${updated.status}.`, "success");
      setReceive(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  const run = async (action: () => Promise<unknown>, message: string) => {
    try {
      await action();
      notify(message, "success");
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : String(cause), "error");
    }
  };

  return (
    <>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ justifyContent: "space-between", alignItems: { xs: "stretch", sm: "center" } }}>
        <Typography variant="body2" color="text.secondary">
          {data?.orders.length ?? 0} purchase order(s) · {lowSuggestions.length} item(s) at or below reorder level
        </Typography>
        <Stack direction="row" spacing={1}>
          <Button size="small" variant="outlined" disabled={lowSuggestions.length === 0} onClick={() => openNew(lowSuggestions)}>
            PO from reorder suggestions
          </Button>
          <Button size="small" variant="contained" startIcon={<AddIcon />} onClick={() => openNew()}>
            New purchase order
          </Button>
        </Stack>
      </Stack>

      {lowSuggestions.length > 0 ? (
        <SectionCard sx={{ p: 2 }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>Reorder suggestions</Typography>
          <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
            {lowSuggestions.map((row) => (
              <Chip
                key={row.item.id}
                color="warning"
                variant="outlined"
                label={`${row.item.name}: available ${row.available}, order ${row.suggestedQty ?? 1}`}
              />
            ))}
          </Stack>
        </SectionCard>
      ) : null}

      <SectionCard sx={{ p: 0, overflow: "hidden" }}>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>PO</TableCell>
                <TableCell>Supplier</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Total</TableCell>
                <TableCell>Dates</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(data?.orders ?? []).map((order) => {
                const supplier = data?.suppliers.find((candidate) => candidate.id === order.supplierId);
                const lines = data?.linesByPo.get(order.id) ?? [];
                return (
                  <TableRow key={order.id}>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{order.poNumber}</Typography>
                      <Typography variant="caption" color="text.secondary">{lines.length} line(s)</Typography>
                    </TableCell>
                    <TableCell>{supplier?.name ?? "Supplier"}</TableCell>
                    <TableCell><Chip size="small" variant="outlined" label={order.status} color={order.status === "Received" ? "success" : order.status === "Cancelled" ? "default" : "warning"} /></TableCell>
                    <TableCell align="right">{formatMoney(order.total)}</TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary">
                        {order.expectedAt ? `Expected ${formatDate(order.expectedAt)}` : "No expected date"}
                        {order.receivedAt ? ` · Received ${formatDate(order.receivedAt)}` : ""}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      {order.status === "Draft" ? (
                        <>
                          <Button size="small" onClick={() => openEdit(order)}>Edit</Button>
                          <Button size="small" onClick={() => void run(() => markPurchaseOrderOrdered(order.id), `${order.poNumber} ordered.`)}>Order</Button>
                          <Button size="small" color="error" onClick={() => void run(() => cancelPurchaseOrder(order.id), `${order.poNumber} cancelled.`)}>Cancel</Button>
                        </>
                      ) : null}
                      {order.status === "Ordered" || order.status === "PartiallyReceived" ? (
                        <>
                          <Button
                            size="small"
                            variant="contained"
                            onClick={() => {
                              const quantities: Record<string, string> = {};
                              for (const line of lines) {
                                quantities[line.id] = String(Math.max(0, line.quantity - line.receivedQuantity));
                              }
                              setReceive({ order, lines, quantities });
                              setError(null);
                            }}
                          >
                            Receive
                          </Button>
                          {order.status === "Ordered" ? (
                            <Button size="small" color="error" onClick={() => void run(() => cancelPurchaseOrder(order.id), `${order.poNumber} cancelled.`)}>Cancel</Button>
                          ) : null}
                        </>
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })}
              {data && data.orders.length === 0 ? (
                <TableRow><TableCell colSpan={6}><Typography variant="body2" color="text.secondary">No purchase orders yet.</Typography></TableCell></TableRow>
              ) : null}
            </TableBody>
          </Table>
        </TableContainer>
      </SectionCard>

      <FormDialog open={poForm !== null} onClose={() => setPoForm(null)} title={poForm?.id ? "Edit purchase order" : "New purchase order"} error={error} busy={saving} confirmLabel="Save draft PO" onConfirm={handleSavePo} maxWidth="md">
        {poForm ? (
          <Stack spacing={2}>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <FormControl fullWidth size="small">
                <InputLabel id="po-supplier-label">Supplier</InputLabel>
                <Select labelId="po-supplier-label" label="Supplier" value={poForm.supplierId} onChange={(e) => setPoForm({ ...poForm, supplierId: String(e.target.value) })}>
                  {(data?.suppliers ?? []).map((supplier) => (
                    <MenuItem key={supplier.id} value={supplier.id}>{supplier.name}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField label="Expected date" type="date" size="small" fullWidth value={poForm.expectedAt} onChange={(e) => setPoForm({ ...poForm, expectedAt: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
            </Stack>
            <TextField label="Notes" size="small" fullWidth value={poForm.notes} onChange={(e) => setPoForm({ ...poForm, notes: e.target.value })} />
            <Stack spacing={1}>
              <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
                <Typography variant="subtitle2">Lines</Typography>
                <Button size="small" startIcon={<AddIcon />} onClick={() => setPoForm({ ...poForm, lines: [...poForm.lines, { itemId: "", quantity: "1", unitCost: "0.00" }] })}>Add line</Button>
              </Stack>
              {poForm.lines.map((line, index) => (
                <Stack key={index} direction={{ xs: "column", sm: "row" }} spacing={1}>
                  <FormControl size="small" sx={{ flex: 2 }}>
                    <InputLabel id={`po-line-item-${index}`}>Item</InputLabel>
                    <Select
                      labelId={`po-line-item-${index}`}
                      label="Item"
                      value={line.itemId}
                      onChange={(e) => {
                        const itemId = String(e.target.value);
                        const item = data?.items.find((candidate) => candidate.id === itemId);
                        const next = [...poForm.lines];
                        next[index] = { ...line, itemId, unitCost: item ? formatMoneyInput(item.cost ?? 0) : line.unitCost };
                        setPoForm({ ...poForm, lines: next });
                      }}
                    >
                      {(data?.items ?? []).map((item) => (
                        <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <TextField label="Qty" size="small" sx={{ width: { xs: "100%", sm: 90 } }} value={line.quantity} onChange={(e) => { const next = [...poForm.lines]; next[index] = { ...line, quantity: e.target.value }; setPoForm({ ...poForm, lines: next }); }} slotProps={{ htmlInput: { inputMode: "decimal" } }} />
                  <TextField label="Unit cost (PHP)" size="small" sx={{ width: { xs: "100%", sm: 130 } }} value={line.unitCost} onChange={(e) => { const next = [...poForm.lines]; next[index] = { ...line, unitCost: e.target.value }; setPoForm({ ...poForm, lines: next }); }} slotProps={{ htmlInput: { inputMode: "decimal" } }} />
                  <Button size="small" color="error" onClick={() => setPoForm({ ...poForm, lines: poForm.lines.filter((_line, current) => current !== index) })} disabled={poForm.lines.length <= 1}>Remove</Button>
                </Stack>
              ))}
            </Stack>
          </Stack>
        ) : null}
      </FormDialog>

      <FormDialog open={receive !== null} onClose={() => setReceive(null)} title={receive ? `Receive ${receive.order.poNumber}` : "Receive stock"} error={error} busy={saving} confirmLabel="Receive stock" onConfirm={handleReceive} maxWidth="sm">
        {receive ? (
          <Stack spacing={2}>
            {receive.lines.map((line) => {
              const item = data?.items.find((candidate) => candidate.id === line.itemId);
              const remaining = line.quantity - line.receivedQuantity;
              return (
                <Stack key={line.id} direction="row" spacing={2} sx={{ alignItems: "center", justifyContent: "space-between" }}>
                  <Stack spacing={0}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{item?.name ?? "Item"}</Typography>
                    <Typography variant="caption" color="text.secondary">Ordered {line.quantity} · received {line.receivedQuantity} · unit cost {formatMoney(line.unitCost)}</Typography>
                  </Stack>
                  <TextField
                    label="Receive now"
                    size="small"
                    sx={{ width: 120 }}
                    value={receive.quantities[line.id] ?? ""}
                    onChange={(e) => setReceive({ ...receive, quantities: { ...receive.quantities, [line.id]: e.target.value } })}
                    helperText={`Max ${remaining}`}
                    slotProps={{ htmlInput: { inputMode: "decimal" } }}
                  />
                </Stack>
              );
            })}
          </Stack>
        ) : null}
      </FormDialog>
    </>
  );
}
