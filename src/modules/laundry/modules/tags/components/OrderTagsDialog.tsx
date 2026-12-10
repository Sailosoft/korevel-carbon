"use client";

import { useEffect, useRef, useState } from "react";
import Autocomplete from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import type { Tag } from "../../../db/types";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { useAllTags, useOrderTags } from "../hooks/useTags";
import { setOrderTags } from "../services/tagService";
import { TagManagerDialog } from "./TagManagerDialog";

type OrderTagsDialogProps = {
  open: boolean;
  orderId: string | null;
  onClose: () => void;
};

export function OrderTagsDialog({ open, orderId, onClose }: OrderTagsDialogProps) {
  const tags = useAllTags();
  const orderTags = useOrderTags(orderId);
  const notify = useUiStore((state) => state.notify);
  const [selected, setSelected] = useState<Tag[]>([]);
  const [managerOpen, setManagerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initialized = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      initialized.current = null;
      return;
    }
    if (!orderId || orderTags === undefined) return;
    if (initialized.current === orderId) return;
    initialized.current = orderId;
    setSelected(orderTags);
  }, [open, orderId, orderTags]);

  const handleSave = async () => {
    if (!orderId || saving) return;
    setSaving(true);
    setError(null);
    try {
      await setOrderTags(orderId, selected.map((tag) => tag.id));
      notify("Order tags updated.", "success");
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <FormDialog
        open={open}
        onClose={onClose}
        title="Order tags"
        description="Attach tags for filtering, prioritization, or quick identification."
        error={error}
        busy={saving}
        confirmLabel="Save tags"
        onConfirm={handleSave}
        maxWidth="xs"
      >
        <Stack spacing={1.5}>
          <Autocomplete
            multiple
            options={tags ?? []}
            value={selected}
            onChange={(_event, value) => setSelected(value)}
            getOptionLabel={(option) => option.name}
            isOptionEqualToValue={(option, value) => option.id === value.id}
            getOptionDisabled={(option) =>
              option.deletedAt !== null &&
              !selected.some((tag) => tag.id === option.id)
            }
            disabled={tags === undefined}
            renderInput={(params) => (
              <TextField {...params} label="Tags" size="small" placeholder="Select tags" />
            )}
          />
          <Button size="small" onClick={() => setManagerOpen(true)} sx={{ alignSelf: "flex-start" }}>
            Manage tags
          </Button>
        </Stack>
      </FormDialog>

      <TagManagerDialog open={managerOpen} onClose={() => setManagerOpen(false)} />
    </>
  );
}
