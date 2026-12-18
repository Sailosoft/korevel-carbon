"use client";

import { useEffect, useState, type ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { seedIfEmpty } from "../../db/seed";
import { laundryDb } from "../../db/database";
import { useAuthStore } from "../../stores/authStore";
import { resolveDefaultActorId } from "../../modules/auth/services/authService";
import { ensureBaseline } from "../../db/baseline";

export function LaundryBootstrap({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    seedIfEmpty()
      .then(async () => {
        await ensureBaseline();
        const storedId = useAuthStore.getState().currentUserId;
        let valid = false;
        if (storedId) {
          const user = await laundryDb.users.get(storedId);
          valid = Boolean(user && user.deletedAt === null && user.isActive);
        }
        if (!valid) {
          const fallbackId = await resolveDefaultActorId();
          if (fallbackId) useAuthStore.getState().setCurrentUserId(fallbackId);
        }
        try {
          const { expireCustomerPackages } = await import("../../modules/loyalty/services/loyaltyService");
          await expireCustomerPackages();
        } catch {
          // non-blocking maintenance
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : String(cause));
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <Container maxWidth="sm" sx={{ py: 8 }}>
        <Alert severity="error" variant="outlined">
          Failed to initialise the offline laundry database: {error}
        </Alert>
      </Container>
    );
  }

  if (!ready) {
    return (
      <Box sx={{ minHeight: "100dvh", display: "grid", placeItems: "center", px: 2 }}>
        <Stack spacing={2} sx={{ alignItems: "center" }}>
          <CircularProgress />
          <Typography variant="body2" color="text.secondary">
            Preparing Laundry Ops…
          </Typography>
        </Stack>
      </Box>
    );
  }

  return <>{children}</>;
}
