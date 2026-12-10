"use client";

import type { ReactNode } from "react";
import Stack from "@mui/material/Stack";

export function ToolbarStack({ children }: { children: ReactNode }) {
  return (
    <Stack
      direction={{ xs: "column", sm: "row" }}
      spacing={1.5}
      sx={{
        alignItems: { xs: "stretch", sm: "center" },
        flexWrap: "wrap",
        "& > *": { minWidth: 0 },
      }}
    >
      {children}
    </Stack>
  );
}
