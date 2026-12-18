"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import MenuIcon from "@mui/icons-material/Menu";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { LAUNDRY_SIDEBAR_SX } from "../../theme";
import { useUiStore } from "../../stores/uiStore";
import {
  LAUNDRY_BRAND_TILE_SX,
  LaundrySidebarContent,
} from "./LaundrySidebarContent";
import { LaundrySnackbar } from "./LaundrySnackbar";
import { LaundryTopBar } from "./LaundryTopBar";

const SIDEBAR_WIDTH = 260;
const SIDEBAR_RAIL_WIDTH = 76;

export function LaundryAppShell({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const collapsed = useUiStore((state) => state.sidebarCollapsed);

  useEffect(() => {
    void useUiStore.persist.rehydrate();
  }, []);

  if (
    pathname.startsWith("/modules/laundry/print/") ||
    pathname.startsWith("/modules/laundry/track/")
  ) {
    return (
      <Box sx={{ minHeight: "100dvh", bgcolor: "white", "@media print": { bgcolor: "white" } }}>
        {children}
        <LaundrySnackbar />
      </Box>
    );
  }

  return (
    <Box sx={{ display: "flex", minHeight: "100dvh" }}>
      <Drawer
        variant="permanent"
        anchor="left"
        sx={{
          display: { xs: "none", md: "block" },
          flexShrink: 0,
          width: collapsed ? SIDEBAR_RAIL_WIDTH : SIDEBAR_WIDTH,
          transition: theme.transitions.create("width"),
        }}
        slotProps={{
          paper: {
            sx: {
              ...LAUNDRY_SIDEBAR_SX,
              position: "sticky",
              top: 0,
              height: "100dvh",
              width: "100%",
              boxSizing: "border-box",
              overflowX: "hidden",
              pt: "env(safe-area-inset-top)",
              pb: "env(safe-area-inset-bottom)",
            },
          },
        }}
      >
        <LaundrySidebarContent collapsed={collapsed} showCollapseToggle />
      </Drawer>

      <Drawer
        variant="temporary"
        anchor="left"
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        ModalProps={{ keepMounted: true }}
        sx={{ display: { md: "none" } }}
        slotProps={{
          paper: {
            sx: {
              ...LAUNDRY_SIDEBAR_SX,
              width: { xs: "min(86vw, 300px)", sm: SIDEBAR_WIDTH },
              boxSizing: "border-box",
              pt: "env(safe-area-inset-top)",
              pb: "env(safe-area-inset-bottom)",
            },
          },
        }}
      >
        <LaundrySidebarContent
          collapsed={false}
          showCollapseToggle={false}
          onNavigate={() => setMobileOpen(false)}
        />
      </Drawer>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minWidth: 0,
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          overflowX: "hidden",
          bgcolor: "background.default",
          backgroundImage:
            "radial-gradient(900px circle at 0% 0%, rgba(15, 118, 110, 0.12), transparent 45%), radial-gradient(700px circle at 100% 0%, rgba(217, 119, 6, 0.08), transparent 40%)",
          backgroundAttachment: { xs: "scroll", md: "fixed" },
        }}
      >
        <AppBar
          position="sticky"
          elevation={0}
          sx={{
            display: { md: "none" },
            color: "text.primary",
            bgcolor: "rgba(255, 255, 255, 0.82)",
            backgroundImage:
              "linear-gradient(120deg, rgba(255, 255, 255, 0.94), rgba(238, 247, 245, 0.78))",
            backdropFilter: "blur(14px)",
            WebkitBackdropFilter: "blur(14px)",
            borderBottom: "1px solid rgba(15, 118, 110, 0.14)",
            boxShadow: "none",
            pt: "env(safe-area-inset-top)",
          }}
        >
          <Toolbar sx={{ minHeight: 60, gap: 1.25, px: { xs: 1.5, sm: 2.5 } }}>
            <IconButton
              edge="start"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
            >
              <MenuIcon />
            </IconButton>
            <Box aria-hidden sx={LAUNDRY_BRAND_TILE_SX}>
              L
            </Box>
            <Typography
              variant="subtitle1"
              noWrap
              sx={{ fontWeight: 800, letterSpacing: "-0.01em" }}
            >
              Laundry Ops
            </Typography>
          </Toolbar>
        </AppBar>

        <LaundryTopBar />

        <Container
          maxWidth="xl"
          sx={{
            flex: 1,
            px: { xs: 2, sm: 3 },
            py: { xs: 2.5, sm: 3, md: 4 },
            pb: "calc(24px + env(safe-area-inset-bottom))",
          }}
        >
          {children}
        </Container>
      </Box>

      <LaundrySnackbar />
    </Box>
  );
}
