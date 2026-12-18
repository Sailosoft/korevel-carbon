"use client";

import { useState } from "react";
import Alert from "@mui/material/Alert";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { Item } from "../../../db/types";
import { formatQuantity } from "../../../lib/format";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { ITEM_UNIT_LABEL } from "../../catalog/types";
import { adjust, restock, wastage } from "../services/stockService";

type StockActionMode = "restock" | "adjust" | "wastage";

const REASONS = ["Correction", "Damaged", "Expired", "Spilled", "Lost", "Cycle variance", "Other"];

type StockActionDialogProps = {
  open: boolean;
  mode: StockActionMode;
  item: Item | null;
  onClose: () => void;
};

export function StockActionDialog({ open, mode, item, onClose }: StockActionDialogProps) {
  const notify = useUiStore((state) => state.notify);
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("Correction");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const itemId = item?.id ?? null;
  const [previous, setPrevious] = useState({ open, itemId, mode });
  if (previous.open !== open || previous.itemId !== itemId || previous.mode !== mode) {
    setPrevious({ open, itemId, mode });
    if (open) {
      setQuantity("");
      setNote("");
      setReason("Correction");
      setError(null);
    }
  }

  const handleSave = async () => {
    if (saving || !item) return;
    setSaving(true);
    setError(null);
    try {
      const parsed = Number(quantity);
      if (!Number.isFinite(parsed) || parsed === 0) {
        throw new Error("Quantity must be a non-zero number.");
      }
      if (mode === "restock") {
        const updated = await restock({ itemId: item.id, quantity: parsed, note });
        notify(
          `${updated.name} restocked to ${formatQuantity(
            updated.stockQuantity,
            ITEM_UNIT_LABEL[updated.unit],
          )}.`,
          "success",
        );
      } else if (mode === "wastage") {
        const updated = await wastage({ itemId: item.id, quantity: Math.abs(parsed), note, reason });
        notify(
          `${updated.name} wastage recorded: ${formatQuantity(updated.stockQuantity, ITEM_UNIT_LABEL[updated.unit])} remaining.`,
          "success",
        );
      } else {
        const result = await adjust({ itemId: item.id, quantity: parsed, note, reason });
        notify(
          `${result.item.name} adjusted to ${formatQuantity(
            result.item.stockQuantity,
            ITEM_UNIT_LABEL[result.item.unit],
          )}.${result.negative ? " Stock is now negative." : ""}`,
          result.negative ? "warning" : "success",
        );
      }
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
      title={mode === "restock" ? "Restock item" : mode === "wastage" ? "Record wastage" : "Adjust stock"}
      description={
        item
          ? `${item.name} · on hand ${formatQuantity(
              item.stockQuantity,
              ITEM_UNIT_LABEL[item.unit],
            )}`
          : "This item no longer exists."
      }
      error={error}
      busy={saving}
      confirmLabel={mode === "restock" ? "Restock" : mode === "wastage" ? "Record wastage" : "Apply adjustment"}
      onConfirm={handleSave}
      maxWidth="xs"
    >
      <Stack spacing={2}>
        <TextField
          label={mode === "restock" ? "Quantity to add" : mode === "wastage" ? "Quantity wasted" : "Adjustment quantity"}
          size="small"
          fullWidth
          autoFocus
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
          slotProps={{ htmlInput: { inputMode: "decimal" } }}
          helperText={
            mode === "restock"
              ? "Positive quantity in the item's unit."
              : mode === "wastage"
                ? "Positive quantity removed from stock."
                : "Positive adds stock; negative removes stock."
          }
        />
        {mode !== "restock" ? (
          <FormControl fullWidth size="small">
            <InputLabel id="stock-reason-label">Reason</InputLabel>
            <Select labelId="stock-reason-label" label="Reason" value={reason} onChange={(event) => setReason(event.target.value)}>
              {REASONS.map((option) => (
                <MenuItem key={option} value={option}>{option}</MenuItem>
              ))}
            </Select>
          </FormControl>
        ) : null}
        <TextField
          label="Note"
          size="small"
          fullWidth
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        {mode === "adjust" ? (
          <Alert severity="warning">
            Negative adjustments reduce stock immediately. To reverse an order&apos;s stock, cancel the
            order or use “Restore stock” on a cancelled order so reversal movements stay linked.
          </Alert>
        ) : null}
        {mode === "restock" ? (
          <Typography variant="caption" color="text.secondary">
            A Restock movement is written with the signed quantity.
          </Typography>
        ) : null}
      </Stack>
    </FormDialog>
  );
}
