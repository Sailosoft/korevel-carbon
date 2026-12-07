"use client";

import Card, { type CardProps } from "@mui/material/Card";
import type { SxProps, Theme } from "@mui/material/styles";
import { LAUNDRY_PANEL_SX } from "../../theme";

export function SectionCard({ sx, ...rest }: CardProps) {
  const mergedSx: SxProps<Theme> = Array.isArray(sx)
    ? [LAUNDRY_PANEL_SX, ...sx]
    : sx
      ? [LAUNDRY_PANEL_SX, sx]
      : LAUNDRY_PANEL_SX;

  return <Card {...rest} sx={mergedSx} />;
}
