"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import type { Route } from "next";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";

type ClickableCellProps = {
  children: ReactNode;
  href?: Route;
  onClick?: () => void;
  title?: string;
  weight?: number;
};

const labelSx = {
  fontWeight: 600,
  color: "inherit",
  textAlign: "left",
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
  maxWidth: "100%",
} as const;

export function ClickableCell({ children, href, onClick, title, weight }: ClickableCellProps) {
  const label = (
    <Box component="span" sx={{ ...labelSx, fontWeight: weight ?? labelSx.fontWeight }}>
      {children}
    </Box>
  );

  if (href) {
    return (
      <Box
        component={Link}
        href={href}
        title={title}
        sx={{
          display: "inline-flex",
          alignItems: "center",
          maxWidth: "100%",
          color: "inherit",
          textDecoration: "none",
          "&:hover > span": { textDecoration: "underline" },
        }}
      >
        {label}
      </Box>
    );
  }

  return (
    <ButtonBase
      onClick={onClick}
      title={title}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "flex-start",
        maxWidth: "100%",
        borderRadius: 1,
        px: 0.25,
        mx: -0.25,
        color: "inherit",
        textAlign: "left",
        "&:hover > span": { textDecoration: "underline" },
      }}
    >
      {label}
    </ButtonBase>
  );
}
