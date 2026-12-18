"use client";

import type { ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import type { PermissionKey } from "../../db/types";
import { useAuth } from "../../modules/auth/hooks/useAuth";
import { hasPermission } from "../../modules/auth/permissions";

export function RequirePermission({
  permission,
  children,
}: {
  permission: PermissionKey;
  children: ReactNode;
}) {
  const auth = useAuth();
  if (auth === undefined) return <PageLoading />;
  const allowed = auth ? hasPermission(auth.role, permission) : false;
  if (!allowed) {
    return (
      <Box sx={{ py: 4 }}>
        <Alert severity="warning" variant="outlined">
          Access denied. Your current role does not have the <strong>{permission}</strong> permission.
          Use “Login As” in the header to switch to an authorized account.
        </Alert>
      </Box>
    );
  }
  return <>{children}</>;
}

export function PageLoading() {
  return (
    <Box sx={{ py: 10, display: "grid", placeItems: "center" }}>
      <CircularProgress />
    </Box>
  );
}
