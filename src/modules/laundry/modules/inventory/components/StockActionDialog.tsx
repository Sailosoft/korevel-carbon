"use client";

import { useState } from "react";
import Alert from "@mui/material/Alert";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { Item } from "../../../db/types";
import { formatQuantity } from "../../../lib/format";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { ITEM_UNIT_LABEL } from "../../catalog/types";
import { adjust, restock } from "../services/stockService";

type StockActionMode = "restock" | "adjust";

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
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const itemId = item?.id ?? null;
  const [previous, setPrevious] = useState({ open, itemId, mode });
  if (previous.open !== open || previous.itemId !== itemId || previous.mode !== mode) {
    setPrevious({ open, itemId, mode });
    if (open) {
      setQuantity("");
      setNote("");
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
      } else {
        const result = await adjust({ itemId: item.id, quantity: parsed, note });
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
      title={mode === "restock" ? "Restock item" : "Adjust stock"}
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
      confirmLabel={mode === "restock" ? "Restock" : "Apply adjustment"}
      onConfirm={handleSave}
      maxWidth="xs"
    >
      <Stack spacing={2}>
        <TextField
          label={mode === "restock" ? "Quantity to add" : "Adjustment quantity"}
          size="small"
          fullWidth
          autoFocus
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
          slotProps={{ htmlInput: { inputMode: "decimal" } }}
          helperText={
            mode === "restock"
              ? "Positive quantity in the item's unit."
              : "Positive adds stock; negative removes stock."
          }
        />
        <TextField
          label="Note"
          size="small"
          fullWidth
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        {mode === "adjust" ? (
          <Alert severity="warning">
            Negative adjustments reduce the cached balance immediately. They do not reverse service
            consumption for past orders.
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
