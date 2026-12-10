"use client";

import { useState } from "react";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { OrderNote } from "../../../db/types";
import { formatDateTime } from "../../../lib/format";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { SectionCard } from "../../../shared/components/SectionCard";
import { useUiStore } from "../../../stores/uiStore";
import { useOrderNotes } from "../hooks/useOrderNotes";
import { deleteOrderNote } from "../services/orderNoteService";
import { NoteDialog } from "./NoteDialog";

type OrderNotesPanelProps = {
  orderId: string;
};

type NoteDialogState = { note: OrderNote | null } | null;

export function OrderNotesPanel({ orderId }: OrderNotesPanelProps) {
  const notes = useOrderNotes(orderId);
  const notify = useUiStore((state) => state.notify);
  const [dialog, setDialog] = useState<NoteDialogState>(null);
  const [deleteTarget, setDeleteTarget] = useState<OrderNote | null>(null);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await deleteOrderNote(deleteTarget.id);
    notify("Note removed.", "success");
  };

  return (
    <SectionCard sx={{ p: 2.5 }}>
      <Stack spacing={1.5}>
        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
          <Typography variant="h6" component="h2">
            Notes{notes ? ` (${notes.length})` : ""}
          </Typography>
          <Button size="small" variant="outlined" onClick={() => setDialog({ note: null })}>
            Add note
          </Button>
        </Stack>
        <Divider />
        {notes === undefined ? (
          <Typography variant="body2" color="text.secondary">
            Loading notes…
          </Typography>
        ) : notes.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No notes yet. Add customer instructions or internal reminders here.
          </Typography>
        ) : (
          notes.map((note) => (
            <Stack
              key={note.id}
              direction={{ xs: "column", sm: "row" }}
              spacing={1}
              sx={{ justifyContent: "space-between", alignItems: { xs: "stretch", sm: "flex-start" } }}
            >
              <Stack spacing={0.5} sx={{ minWidth: 0, flex: 1 }}>
                <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
                  {note.body}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {formatDateTime(note.createdAt)}
                  {note.updatedAt !== note.createdAt
                    ? ` · edited ${formatDateTime(note.updatedAt)}`
                    : ""}
                </Typography>
              </Stack>
              <Stack direction="row" spacing={0.25} sx={{ flexShrink: 0 }}>
                <IconButton
                  size="small"
                  aria-label="Edit note"
                  onClick={() => setDialog({ note })}
                >
                  <EditOutlinedIcon fontSize="small" />
                </IconButton>
                <IconButton
                  size="small"
                  aria-label="Delete note"
                  onClick={() => setDeleteTarget(note)}
                >
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              </Stack>
            </Stack>
          ))
        )}
      </Stack>

      <NoteDialog
        open={dialog !== null}
        orderId={orderId}
        note={dialog?.note ?? null}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete note"
        description="Remove this note from the order history?"
        confirmLabel="Delete note"
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </SectionCard>
  );
}
