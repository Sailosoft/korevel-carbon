"use client";

import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import type { SxProps, Theme } from "@mui/material/styles";

type GridCellProps = {
  children: ReactNode;
  justify?: "flex-start" | "center" | "flex-end" | "space-between";
  sx?: SxProps<Theme>;
};

export function GridCell({ children, justify = "flex-start", sx }: GridCellProps) {
  const base = {
    display: "flex",
    alignItems: "center",
    justifyContent: justify,
    width: "100%",
    height: "100%",
    minWidth: 0,
    gap: 0.75,
  } as const;

  return <Box sx={[base, ...(Array.isArray(sx) ? sx : [sx])]}>{children}</Box>;
}
