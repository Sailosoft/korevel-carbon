"use client";

import { useMemo, useState } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import FormControlLabel from "@mui/material/FormControlLabel";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { OrderLine, OrderLineStatus } from "../../../db/types";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { transitionLine } from "../../orders/services/lineService";
import { LINE_STATUS_LABEL, nextLineStatus } from "../../orders/types";

type LineStatusDialogProps = {
  open: boolean;
  line: OrderLine | null;
  onClose: () => void;
};

function allowedTargets(line: OrderLine | null): OrderLineStatus[] {
  if (!line) return [];
  const targets: OrderLineStatus[] = [];
  const next = nextLineStatus(line.lineType, line.status);
  if (next) targets.push(next);
  if (line.status !== "Cancelled" && line.status !== "Delivered") targets.push("Cancelled");
  return targets;
}

export function LineStatusDialog({ open, line, onClose }: LineStatusDialogProps) {
  const notify = useUiStore((state) => state.notify);
  const targets = useMemo(() => allowedTargets(line), [line]);
  const [target, setTarget] = useState<OrderLineStatus>("Cancelled");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const lineId = line?.id ?? null;
  const [previous, setPrevious] = useState({ open, lineId });
  if (previous.open !== open || previous.lineId !== lineId) {
    setPrevious({ open, lineId });
    if (open) {
      setTarget(targets[0] ?? "Cancelled");
      setError(null);
    }
  }

  const handleSave = async () => {
    if (!line || saving) return;
    setSaving(true);
    setError(null);
    try {
      await transitionLine(line.id, target);
      notify(`${line.description} moved to ${LINE_STATUS_LABEL[target]}.`, "success");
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
      title={line ? `Set status — ${line.description}` : "Set status"}
      description={line ? `Current status: ${LINE_STATUS_LABEL[line.status]}.` : undefined}
      error={error}
      busy={saving}
      actions={
        <>
          <Button onClick={onClose} color="inherit" disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={handleSave}
            disabled={saving || targets.length === 0}
            color={target === "Cancelled" ? "error" : "primary"}
          >
            {saving ? "Saving…" : "Apply status"}
          </Button>
        </>
      }
    >
      {targets.length === 0 ? (
        <Alert severity="info">This line cannot change status anymore.</Alert>
      ) : (
        <Stack spacing={1}>
          <Typography variant="body2" color="text.secondary">
            Only valid transitions are shown.
          </Typography>
          <RadioGroup value={target} onChange={(event) => setTarget(event.target.value as OrderLineStatus)}>
            {targets.map((option) => (
              <FormControlLabel
                key={option}
                value={option}
                control={<Radio />}
                label={LINE_STATUS_LABEL[option]}
              />
            ))}
          </RadioGroup>
        </Stack>
      )}
    </FormDialog>
  );
}
