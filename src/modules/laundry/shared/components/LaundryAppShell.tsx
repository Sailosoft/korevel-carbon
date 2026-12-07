"use client";

import { useEffect, useState, type ReactNode } from "react";
import MenuIcon from "@mui/icons-material/Menu";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Drawer from "@mui/material/Drawer";
import Fab from "@mui/material/Fab";
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import { LAUNDRY_SIDEBAR_SX } from "../../theme";
import { useUiStore } from "../../stores/uiStore";
import { LaundrySidebarContent } from "./LaundrySidebarContent";
import { LaundrySnackbar } from "./LaundrySnackbar";

const SIDEBAR_WIDTH = 260;
const SIDEBAR_RAIL_WIDTH = 76;

export function LaundryAppShell({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const collapsed = useUiStore((state) => state.sidebarCollapsed);
  const setSidebarCollapsed = useUiStore((state) => state.setSidebarCollapsed);
  const isDesktop = useMediaQuery(theme.breakpoints.up("md"));

  useEffect(() => {
    void useUiStore.persist.rehydrate();
  }, []);

  useEffect(() => {
    if (!isDesktop || collapsed) return;

    const handleDocumentClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-laundry-sidebar]")) {
        return;
      }
      setSidebarCollapsed(true);
    };

    document.addEventListener("click", handleDocumentClick);
    return () => document.removeEventListener("click", handleDocumentClick);
  }, [collapsed, isDesktop, setSidebarCollapsed]);

  return (
    <Box sx={{ display: "flex", minHeight: "100vh" }}>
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
              height: "100vh",
              width: "100%",
              boxSizing: "border-box",
              overflowX: "hidden",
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
              width: SIDEBAR_WIDTH,
              boxSizing: "border-box",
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

      <Fab
        color="secondary"
        aria-label="Open navigation"
        onClick={() => setMobileOpen(true)}
        sx={{
          position: "fixed",
          bottom: 24,
          left: 24,
          zIndex: theme.zIndex.speedDial,
          display: { xs: "flex", md: "none" },
          bgcolor: "rgba(255, 255, 255, 0.88)",
          color: "primary.main",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          border: "1px solid rgba(15, 118, 110, 0.18)",
          boxShadow: "0 16px 32px -18px rgba(13, 74, 69, 0.6)",
          "&:hover": { bgcolor: "rgba(255, 255, 255, 0.98)" },
        }}
      >
        <MenuIcon />
      </Fab>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minWidth: 0,
          minHeight: "100vh",
          bgcolor: "background.default",
          backgroundImage:
            "radial-gradient(900px circle at 0% 0%, rgba(15, 118, 110, 0.12), transparent 45%), radial-gradient(700px circle at 100% 0%, rgba(217, 119, 6, 0.08), transparent 40%)",
          backgroundAttachment: "fixed",
        }}
      >
        <Container maxWidth="xl" sx={{ py: 4 }}>
          {children}
        </Container>
      </Box>

      <LaundrySnackbar />
    </Box>
  );
}
