"use client";

import { useMemo, type ReactNode } from "react";
import CssBaseline from "@mui/material/CssBaseline";
import { createTheme, ThemeProvider } from "@mui/material/styles";
import { laundryThemeOptions } from "../../theme";

export function LaundryThemeProvider({ children }: { children: ReactNode }) {
  const theme = useMemo(() => createTheme(laundryThemeOptions), []);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}
