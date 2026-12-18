"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useLiveQuery } from "dexie-react-hooks";
import ManageAccountsOutlined from "@mui/icons-material/ManageAccountsOutlined";
import PersonOutlineOutlined from "@mui/icons-material/PersonOutlineOutlined";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import { laundryDb } from "../../db/database";
import { useAuthStore } from "../../stores/authStore";
import { useUiStore } from "../../stores/uiStore";
import { recordActivity } from "../../modules/audit/services/activityService";
import { useAuth, usePermission } from "../../modules/auth/hooks/useAuth";
import { actorFrom } from "../../modules/auth/types";
import { GlobalSearch } from "./GlobalSearch";

export function LaundryTopBar() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const auth = useAuth();
  const currentUserId = useAuthStore((state) => state.currentUserId);
  const setCurrentUserId = useAuthStore((state) => state.setCurrentUserId);
  const notify = useUiStore((state) => state.notify);
  const canManageUsers = usePermission("users.view");

  const bundles = useLiveQuery(async () => {
    const [users, roles] = await Promise.all([laundryDb.users.toArray(), laundryDb.roles.toArray()]);
    const rolesById = new Map(roles.map((role) => [role.id, role]));
    return users
      .filter((user) => user.deletedAt === null && user.isActive)
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
      .map((user) => {
        const role = rolesById.get(user.roleId) ?? null;
        return { user, role, actor: actorFrom(user, role) };
      });
  }, []);

  const actor = auth?.actor;
  const activeId = currentUserId ?? auth?.user.id ?? null;

  const handleSwitch = async (id: string, name: string) => {
    setAnchor(null);
    if (id === activeId) return;
    setCurrentUserId(id);
    notify(`Acting as ${name}.`, "info");
    try {
      await recordActivity({
        module: "Auth",
        entityType: "user",
        entityId: id,
        action: "LoginAs",
        summary: `Switched active account to ${name}.`,
      });
    } catch {
      // best effort
    }
  };

  return (
    <AppBar
      position="sticky"
      elevation={0}
      sx={{
        color: "text.primary",
        bgcolor: "rgba(255,255,255,0.88)",
        backdropFilter: "blur(14px)",
        WebkitBackdropFilter: "blur(14px)",
        borderBottom: "1px solid rgba(15, 118, 110, 0.14)",
        boxShadow: "none",
      }}
    >
      <Toolbar sx={{ minHeight: { xs: 52, sm: 58 }, gap: 1.5, px: { xs: 1.5, sm: 3 } }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <GlobalSearch compact />
        </Box>
        {actor ? (
          <Stack direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0 }}>
            <Box sx={{ display: { xs: "none", sm: "block" }, textAlign: "right", minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.2 }} noWrap>
                {actor.name}
              </Typography>
              <Typography variant="caption" color="text.secondary" noWrap>
                {actor.roleName}
              </Typography>
            </Box>
            {actor.isSuperAdmin ? (
              <Chip size="small" color="primary" label="SystemAdmin · all access" sx={{ display: { xs: "none", md: "inline-flex" } }} />
            ) : null}
          </Stack>
        ) : null}
        <Button
          size="small"
          variant="outlined"
          startIcon={<PersonOutlineOutlined />}
          onClick={(event) => setAnchor(event.currentTarget)}
        >
          Login As
        </Button>
        <Menu
          anchorEl={anchor}
          open={anchor !== null}
          onClose={() => setAnchor(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
          slotProps={{ paper: { sx: { minWidth: 250, maxHeight: 420 } } }}
        >
          <Box sx={{ px: 2, py: 1 }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, textTransform: "uppercase" }}>
              Simulate login as
            </Typography>
          </Box>
          {(bundles ?? []).map((bundle) => (
            <MenuItem
              key={bundle.user.id}
              selected={bundle.user.id === activeId}
              onClick={() => void handleSwitch(bundle.user.id, bundle.actor.name)}
            >
              <ListItemIcon>
                <PersonOutlineOutlined fontSize="small" />
              </ListItemIcon>
              <Stack spacing={0} sx={{ minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {bundle.actor.name}
                  {bundle.user.id === activeId ? " (current)" : ""}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  @{bundle.user.username} · {bundle.actor.roleName}
                </Typography>
              </Stack>
            </MenuItem>
          ))}
          {canManageUsers ? <Divider /> : null}
          {canManageUsers ? (
            <MenuItem
              component={Link}
              href={"/modules/laundry/users" as Route}
              onClick={() => setAnchor(null)}
            >
              <ListItemIcon>
                <ManageAccountsOutlined fontSize="small" />
              </ListItemIcon>
              Manage users &amp; roles
            </MenuItem>
          ) : null}
        </Menu>
      </Toolbar>
    </AppBar>
  );
}
