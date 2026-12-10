"use client";

import type { ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog, { type DialogProps } from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";

export type FormDialogProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  error?: string | null;
  busy?: boolean;
  busyLabel?: string;
  cancelLabel?: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm?: () => void;
  actions?: ReactNode;
  maxWidth?: DialogProps["maxWidth"];
  fullWidth?: boolean;
  dividers?: boolean;
  fullScreenOnMobile?: boolean;
};

export function FormDialog({
  open,
  onClose,
  title,
  description,
  children,
  error = null,
  busy = false,
  busyLabel = "Working…",
  cancelLabel = "Cancel",
  confirmLabel = "Confirm",
  destructive = false,
  onConfirm,
  actions,
  maxWidth = "sm",
  fullWidth = true,
  dividers = true,
  fullScreenOnMobile = maxWidth !== "xs",
}: FormDialogProps) {
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
  const fullScreen = isPhone && fullScreenOnMobile;

  const handleClose = () => {
    if (!busy) onClose();
  };

  const footer =
    actions ??
    (onConfirm ? (
      <>
        <Button onClick={onClose} color="inherit" disabled={busy}>
          {cancelLabel}
        </Button>
        <Button
          variant="contained"
          color={destructive ? "error" : "primary"}
          onClick={onConfirm}
          disabled={busy}
        >
          {busy ? busyLabel : confirmLabel}
        </Button>
      </>
    ) : null);

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth={maxWidth}
      fullWidth={fullWidth}
      fullScreen={fullScreen}
      slotProps={{
        paper: {
          sx: fullScreen ? { borderRadius: 0 } : undefined,
        },
      }}
    >
      <DialogTitle sx={{ fontWeight: 700, pr: 2 }}>{title}</DialogTitle>
      <DialogContent dividers={dividers} sx={{ px: { xs: 2, sm: 3 } }}>
        <Stack spacing={2} sx={{ pt: dividers ? 0.5 : 0 }}>
          {description ? (
            <Typography variant="body2" color="text.secondary">
              {description}
            </Typography>
          ) : null}
          {error ? <Alert severity="error">{error}</Alert> : null}
          {children}
        </Stack>
      </DialogContent>
      {footer ? (
        <DialogActions
          sx={{
            px: { xs: 2, sm: 3 },
            py: 2,
            pb: "calc(16px + env(safe-area-inset-bottom))",
            flexDirection: { xs: "column", sm: "row" },
            alignItems: { xs: "stretch", sm: "center" },
            "& > :not(style)": { width: { xs: "100%", sm: "auto" } },
            "& > :not(style) ~ :not(style)": { ml: { xs: 0, sm: 1 } },
          }}
        >
          {footer}
        </DialogActions>
      ) : null}
    </Dialog>
  );
}
