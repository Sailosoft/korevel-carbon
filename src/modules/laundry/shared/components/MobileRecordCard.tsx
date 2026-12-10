"use client";

import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { MobileActionMenu, type MobileAction } from "./MobileActionMenu";

type MobileRecordCardProps = {
  primary: ReactNode;
  secondary?: ReactNode;
  status?: ReactNode;
  meta?: ReactNode;
  trailing?: ReactNode;
  actions?: MobileAction[];
  onOpen?: () => void;
};

export function MobileRecordCard({
  primary,
  secondary,
  status,
  meta,
  trailing,
  actions,
  onOpen,
}: MobileRecordCardProps) {
  return (
    <Box
      sx={{
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 2.5,
        bgcolor: "rgba(255, 255, 255, 0.66)",
        p: 1.5,
        display: "flex",
        flexDirection: "column",
        gap: 1,
        minWidth: 0,
      }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start", minWidth: 0 }}>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Box
            role={onOpen ? "button" : undefined}
            tabIndex={onOpen ? 0 : undefined}
            onClick={onOpen}
            onKeyDown={(event) => {
              if (!onOpen) return;
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onOpen();
              }
            }}
            sx={
              onOpen
                ? {
                    minWidth: 0,
                    cursor: "pointer",
                    borderRadius: 1,
                    "&:hover .mobile-card-title": { textDecoration: "underline" },
                    "&:focus-visible": {
                      outline: "2px solid",
                      outlineColor: "primary.main",
                      outlineOffset: 2,
                    },
                  }
                : { minWidth: 0 }
            }
          >
            <Typography
              className="mobile-card-title"
              variant="body2"
              sx={{ fontWeight: 700 }}
              noWrap
            >
              {primary}
            </Typography>
            {secondary ? (
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: "block", minWidth: 0 }}
                noWrap
              >
                {secondary}
              </Typography>
            ) : null}
          </Box>
        </Box>
        <Stack
          direction="row"
          spacing={0.5}
          sx={{ alignItems: "center", flexShrink: 0 }}
        >
          {status}
          {trailing}
          {actions && actions.length > 0 ? <MobileActionMenu actions={actions} /> : null}
        </Stack>
      </Stack>
      {meta ? <Box sx={{ minWidth: 0 }}>{meta}</Box> : null}
    </Box>
  );
}

type MobileFieldProps = {
  label: string;
  value: ReactNode;
  strong?: boolean;
  tone?: "success" | "warning" | "error" | "muted";
};

const TONE_COLOR = {
  success: "success.main",
  warning: "warning.main",
  error: "error.main",
  muted: "text.secondary",
} as const;

export function MobileField({ label, value, strong = false, tone }: MobileFieldProps) {
  return (
    <Stack
      direction="row"
      spacing={1}
      sx={{ justifyContent: "space-between", alignItems: "baseline", minWidth: 0 }}
    >
      <Typography variant="caption" color="text.secondary" noWrap>
        {label}
      </Typography>
      <Typography
        variant="body2"
        noWrap
        sx={{
          fontWeight: strong ? 700 : 500,
          textAlign: "right",
          minWidth: 0,
          color: tone ? TONE_COLOR[tone] : "text.primary",
        }}
      >
        {value}
      </Typography>
    </Stack>
  );
}
