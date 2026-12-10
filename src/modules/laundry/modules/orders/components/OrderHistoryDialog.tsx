"use client";

import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import { formatDateTime } from "../../../lib/format";
import { useOrderEvents } from "../hooks/useOrderEvents";

type OrderHistoryDialogProps = {
  open: boolean;
  orderId: string | null;
  orderNumber: string;
  onClose: () => void;
};

export function OrderHistoryDialog({
  open,
  orderId,
  orderNumber,
  onClose,
}: OrderHistoryDialogProps) {
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
  const events = useOrderEvents(open ? orderId : null);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      fullScreen={isPhone}
      slotProps={{ paper: { sx: isPhone ? { borderRadius: 0 } : undefined } }}
    >
      <DialogTitle sx={{ fontWeight: 700, pr: 2 }}>
        Order history — {orderNumber}
      </DialogTitle>
      <DialogContent dividers>
        {events === undefined ? (
          <Typography variant="body2" color="text.secondary">
            Loading history…
          </Typography>
        ) : events.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No recorded movements yet.
          </Typography>
        ) : (
          <Stack divider={<Divider flexItem />} spacing={1.5}>
            {events.map((event) => (
              <Stack key={event.id} direction="row" spacing={1.5} sx={{ alignItems: "flex-start" }}>
                <Box
                  sx={{
                    width: 10,
                    height: 10,
                    borderRadius: "50%",
                    bgcolor: "primary.main",
                    mt: 0.75,
                    flexShrink: 0,
                  }}
                />
                <Stack spacing={0.25} sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {event.message}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {formatDateTime(event.createdAt)} · {event.type}
                  </Typography>
                </Stack>
              </Stack>
            ))}
          </Stack>
        )}
      </DialogContent>
      <DialogActions
        sx={{ px: { xs: 2, sm: 3 }, py: 2, pb: "calc(16px + env(safe-area-inset-bottom))" }}
      >
        <Button onClick={onClose} color="inherit" sx={{ width: { xs: "100%", sm: "auto" } }}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
