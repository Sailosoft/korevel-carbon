"use client";

import type { SvgIconComponent } from "@mui/icons-material";
import { GridActionsCellItem } from "@mui/x-data-grid";

type GridActionIcon = SvgIconComponent;

type BuildGridActionArgs = {
  key: string;
  label: string;
  icon: GridActionIcon;
  onClick: () => void;
  color?: string;
};

export function buildGridAction({
  key,
  label,
  icon: Icon,
  onClick,
  color,
}: BuildGridActionArgs) {
  return (
    <GridActionsCellItem
      key={key}
      label={label}
      icon={<Icon fontSize="small" sx={{ color: color ?? "text.secondary" }} />}
      onClick={onClick}
    />
  );
}
