import type { CSSObject, SxProps, Theme, ThemeOptions } from "@mui/material/styles";
import type {} from "@mui/x-data-grid/themeAugmentation";

const LAUNDRY_SURFACE: CSSObject = {
  backgroundColor: "rgba(255, 255, 255, 0.74)",
  backgroundImage:
    "linear-gradient(155deg, rgba(255, 255, 255, 0.95), rgba(255, 255, 255, 0.6))",
  border: "1px solid rgba(15, 118, 110, 0.14)",
  backdropFilter: "blur(14px)",
  WebkitBackdropFilter: "blur(14px)",
  boxShadow: "0 24px 48px -34px rgba(13, 74, 69, 0.5)",
};

/** Shared translucent surface for panels and stat cards. */
export const LAUNDRY_PANEL_SX: SxProps<Theme> = {
  ...LAUNDRY_SURFACE,
  borderRadius: "16px",
};

/** Shared DataGrid overrides so every table behaves the same on touch screens. */
export const LAUNDRY_DATA_GRID_SX: SxProps<Theme> = {
  border: 0,
  bgcolor: "transparent",
  fontSize: { xs: 13, sm: 14 },
  "& .MuiDataGrid-columnHeader": {
    px: 1.5,
  },
  "& .MuiDataGrid-cell": {
    px: 1.5,
  },
  "& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within": {
    outline: "none",
  },
  "& .MuiDataGrid-columnHeader:focus, & .MuiDataGrid-columnHeader:focus-within": {
    outline: "none",
  },
  "& .MuiDataGrid-footerContainer": {
    minHeight: 52,
  },
};

/** Translucent surface for the sidebar drawer paper. */
export const LAUNDRY_SIDEBAR_SX: CSSObject = {
  backgroundColor: "rgba(255, 255, 255, 0.76)",
  backgroundImage:
    "linear-gradient(155deg, rgba(255, 255, 255, 0.96), rgba(235, 250, 247, 0.66))",
  backdropFilter: "blur(14px)",
  WebkitBackdropFilter: "blur(14px)",
  borderRight: "1px solid rgba(15, 118, 110, 0.16)",
  boxShadow: "0 24px 48px -34px rgba(13, 74, 69, 0.5)",
};

export const laundryThemeOptions: ThemeOptions = {
  palette: {
    mode: "light",
    primary: { main: "#0f766e", light: "#2dd4bf", dark: "#115e59" },
    secondary: { main: "#d97706", light: "#fbbf24", dark: "#b45309" },
    background: { default: "#eef7f5", paper: "#ffffff" },
    text: { primary: "#123c38", secondary: "#54716d" },
    divider: "rgba(15, 118, 110, 0.14)",
    success: { main: "#15803d" },
    warning: { main: "#b45309" },
    error: { main: "#b91c1c" },
  },
  shape: { borderRadius: 16 },
  typography: {
    fontFamily: "var(--font-geist-sans), Arial, Helvetica, sans-serif",
    h4: { fontWeight: 700, letterSpacing: "-0.02em" },
    h5: { fontWeight: 700 },
    h6: { fontWeight: 700 },
    button: { textTransform: "none", fontWeight: 600 },
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: 10,
          [theme.breakpoints.down("sm")]: {
            minHeight: 44,
          },
        }),
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          [theme.breakpoints.down("sm")]: {
            padding: 10,
          },
        }),
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: { minHeight: 44 },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          [theme.breakpoints.down("sm")]: {
            minHeight: 44,
          },
        }),
      },
    },
    MuiDialogTitle: {
      styleOverrides: {
        root: ({ theme }) => ({
          fontWeight: 700,
          [theme.breakpoints.down("sm")]: {
            fontSize: "1.1rem",
          },
        }),
      },
    },
    MuiDialogActions: {
      styleOverrides: {
        root: { gap: 8 },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: "rgba(255, 255, 255, 0.74)",
          backgroundImage:
            "linear-gradient(120deg, rgba(255, 255, 255, 0.92), rgba(238, 247, 245, 0.68))",
          color: "#123c38",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          borderBottom: "1px solid rgba(15, 118, 110, 0.14)",
          boxShadow: "none",
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: { ...LAUNDRY_SURFACE },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          backgroundColor: "rgba(255, 255, 255, 0.97)",
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
        },
      },
    },
    MuiDataGrid: {
      styleOverrides: {
        root: {
          border: "1px solid rgba(15, 118, 110, 0.12)",
          borderRadius: 16,
          backgroundColor: "rgba(255, 255, 255, 0.55)",
        },
        columnHeaders: {
          backgroundColor: "rgba(15, 118, 110, 0.07)",
        },
        columnHeaderTitle: {
          fontWeight: 700,
        },
        columnHeader: {
          minHeight: 48,
        },
        cell: {
          borderColor: "rgba(15, 118, 110, 0.08)",
          display: "flex",
          alignItems: "center",
        },
        footerContainer: {
          borderTop: "1px solid rgba(15, 118, 110, 0.12)",
        },
      },
    },
  },
};
