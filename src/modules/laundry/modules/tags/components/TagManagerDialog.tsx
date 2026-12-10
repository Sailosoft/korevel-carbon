"use client";

import { useState } from "react";
import AddIcon from "@mui/icons-material/Add";
import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { Tag } from "../../../db/types";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { useAllTags } from "../hooks/useTags";
import { archiveTag, createTag, updateTag } from "../services/tagService";
import { TAG_COLORS, type TagColor } from "../types";
import { TagChips } from "./TagChips";

type TagManagerDialogProps = {
  open: boolean;
  onClose: () => void;
};

export function TagManagerDialog({ open, onClose }: TagManagerDialogProps) {
  const tags = useAllTags();
  const notify = useUiStore((state) => state.notify);
  const [name, setName] = useState("");
  const [color, setColor] = useState<TagColor>(TAG_COLORS[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Tag | null>(null);

  const [previousOpen, setPreviousOpen] = useState(open);
  if (previousOpen !== open) {
    setPreviousOpen(open);
    if (open) {
      setName("");
      setColor(TAG_COLORS[0]);
      setEditingId(null);
      setError(null);
      setArchiveTarget(null);
    }
  }

  const activeTags = (tags ?? []).filter((tag) => tag.deletedAt === null);
  const archivedTags = (tags ?? []).filter((tag) => tag.deletedAt !== null);

  const resetForm = () => {
    setName("");
    setColor(TAG_COLORS[0]);
    setEditingId(null);
    setError(null);
  };

  const handleSubmit = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      if (editingId) {
        await updateTag(editingId, { name, color });
        notify("Tag updated.", "success");
      } else {
        await createTag({ name, color });
        notify("Tag created.", "success");
      }
      resetForm();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    await archiveTag(archiveTarget.id);
    if (editingId === archiveTarget.id) resetForm();
    notify(`${archiveTarget.name} archived.`, "success");
  };

  return (
    <>
      <FormDialog
        open={open}
        onClose={onClose}
        title="Manage tags"
        description="Tags are shared across orders. Archived tags stay on existing orders but cannot be attached to new ones."
        maxWidth="sm"
        actions={
          <Button onClick={onClose} color="inherit">
            Close
          </Button>
        }
      >
        <Stack spacing={2}>
          <Stack spacing={1}>
            <Typography variant="subtitle2">
              {editingId ? "Edit tag" : "Create tag"}
            </Typography>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              <TextField
                label="Tag name"
                size="small"
                fullWidth
                value={name}
                onChange={(event) => setName(event.target.value)}
                error={Boolean(error) && name.trim() === ""}
              />
              <Button
                variant="contained"
                startIcon={editingId ? <EditOutlinedIcon /> : <AddIcon />}
                onClick={handleSubmit}
                disabled={saving}
                sx={{ flexShrink: 0 }}
              >
                {saving ? "Saving…" : editingId ? "Save tag" : "Add tag"}
              </Button>
            </Stack>
            <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
              {TAG_COLORS.map((option) => (
                <Box
                  key={option}
                  component="button"
                  type="button"
                  aria-label={`Use color ${option}`}
                  onClick={() => setColor(option)}
                  sx={{
                    width: 28,
                    height: 28,
                    borderRadius: "50%",
                    border: "2px solid",
                    borderColor: color === option ? "text.primary" : "transparent",
                    bgcolor: option,
                    cursor: "pointer",
                    p: 0,
                  }}
                />
              ))}
            </Stack>
            {editingId ? (
              <Button size="small" color="inherit" onClick={resetForm}>
                Cancel editing
              </Button>
            ) : null}
            {error ? (
              <Typography variant="body2" color="error">
                {error}
              </Typography>
            ) : null}
          </Stack>

          <Divider />

          <Stack spacing={1}>
            <Typography variant="subtitle2">Active tags</Typography>
            {activeTags.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No tags yet.
              </Typography>
            ) : (
              activeTags.map((tag) => (
                <Stack
                  key={tag.id}
                  direction="row"
                  spacing={1}
                  sx={{ alignItems: "center", justifyContent: "space-between" }}
                >
                  <TagChips tags={[tag]} />
                  <Stack direction="row" spacing={0.25}>
                    <IconButton
                      size="small"
                      aria-label={`Edit ${tag.name}`}
                      onClick={() => {
                        setName(tag.name);
                        setColor(tag.color as TagColor);
                        setEditingId(tag.id);
                        setError(null);
                      }}
                    >
                      <EditOutlinedIcon fontSize="small" />
                    </IconButton>
                    <IconButton
                      size="small"
                      aria-label={`Archive ${tag.name}`}
                      onClick={() => setArchiveTarget(tag)}
                    >
                      <ArchiveOutlinedIcon fontSize="small" />
                    </IconButton>
                  </Stack>
                </Stack>
              ))
            )}
          </Stack>

          {archivedTags.length > 0 ? (
            <>
              <Divider />
              <Stack spacing={1}>
                <Typography variant="subtitle2">Archived</Typography>
                <TagChips tags={archivedTags} />
              </Stack>
            </>
          ) : null}
        </Stack>
      </FormDialog>

      <ConfirmDialog
        open={archiveTarget !== null}
        title="Archive tag"
        description={
          archiveTarget
            ? `Archive ${archiveTarget.name}? It stays on existing orders but will no longer be available for new tags.`
            : ""
        }
        confirmLabel="Archive"
        onConfirm={handleArchive}
        onClose={() => setArchiveTarget(null)}
      />
    </>
  );
}
