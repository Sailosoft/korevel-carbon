"use client";

import { useState } from "react";
import TextField from "@mui/material/TextField";
import type { OrderNote } from "../../../db/types";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { addOrderNote, updateOrderNote } from "../services/orderNoteService";

type NoteDialogProps = {
  open: boolean;
  orderId: string | null;
  note: OrderNote | null;
  onClose: () => void;
};

export function NoteDialog({ open, orderId, note, onClose }: NoteDialogProps) {
  const notify = useUiStore((state) => state.notify);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const noteId = note?.id ?? null;
  const [previous, setPrevious] = useState({ open, noteId });
  if (previous.open !== open || previous.noteId !== noteId) {
    setPrevious({ open, noteId });
    if (open) {
      setBody(note?.body ?? "");
      setError(null);
    }
  }

  const handleSave = async () => {
    if (!orderId || saving) return;
    setSaving(true);
    setError(null);
    try {
      if (note) {
        await updateOrderNote(note.id, body);
        notify("Note updated.", "success");
      } else {
        await addOrderNote(orderId, body);
        notify("Note added.", "success");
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
      title={note ? "Edit note" : "Add note"}
      description="Notes stay with the order in its history."
      error={error}
      busy={saving}
      confirmLabel={note ? "Save note" : "Add note"}
      onConfirm={handleSave}
      maxWidth="sm"
    >
      <TextField
        label="Note"
        multiline
        minRows={4}
        fullWidth
        autoFocus
        value={body}
        onChange={(event) => setBody(event.target.value)}
        helperText={`${body.length}/2000 characters`}
      />
    </FormDialog>
  );
}
