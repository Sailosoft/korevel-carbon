"use client";

import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import { alpha } from "@mui/material/styles";
import type { Tag } from "../../../db/types";

type TagChipsProps = {
  tags: Tag[];
  max?: number;
  onDelete?: (tag: Tag) => void;
};

export function TagChips({ tags, max, onDelete }: TagChipsProps) {
  if (tags.length === 0) return null;
  const shown = max === undefined ? tags : tags.slice(0, max);
  const hidden = tags.length - shown.length;

  return (
    <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap", rowGap: 0.5, minWidth: 0 }}>
      {shown.map((tag) => (
        <Chip
          key={tag.id}
          label={tag.name}
          size="small"
          variant={tag.deletedAt ? "outlined" : "filled"}
          onDelete={onDelete ? () => onDelete(tag) : undefined}
          title={tag.deletedAt ? "Archived tag" : undefined}
          sx={{
            fontWeight: 600,
            color: tag.color,
            bgcolor: tag.deletedAt ? "transparent" : alpha(tag.color, 0.12),
            borderColor: alpha(tag.color, 0.4),
          }}
        />
      ))}
      {hidden > 0 ? <Chip label={`+${hidden}`} size="small" variant="outlined" /> : null}
    </Stack>
  );
}
