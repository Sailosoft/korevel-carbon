"use client";

import Link from "next/link";
import type { Route } from "next";
import { useLiveQuery } from "dexie-react-hooks";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { formatDateTime } from "../../../lib/format";
import { isLineOverdue } from "../../../lib/eta";
import { useNow } from "../../../hooks/useNow";
import { useSettings } from "../../settings/hooks/useSettings";
import { lookupTracking } from "../services/garmentService";
import { QrCodeSvg } from "../../printing/components/Codes";

export function TrackPage({ code }: { code: string }) {
  const settings = useSettings();
  const now = useNow(60_000);
  const result = useLiveQuery(async () => lookupTracking(decodeURIComponent(code)), [code]);

  if (result === undefined) {
    return <Box sx={{ p: 4, textAlign: "center" }}><Typography>Loading tracking…</Typography></Box>;
  }
  if (result === null) {
    return (
      <Box sx={{ maxWidth: 520, mx: "auto", p: 3 }}>
        <Typography variant="h5" sx={{ fontWeight: 800, mb: 1 }}>Order not found</Typography>
        <Typography variant="body2" color="text.secondary">
          This tracking link is invalid or the order is no longer available.
        </Typography>
      </Box>
    );
  }
  const overdue = result.dueAt ? new Date(result.dueAt).getTime() < now.getTime() && result.status === "Confirmed" : false;
  const done = result.lines.filter((line) => line.status === "Ready" || line.status === "Claimed").length;
  const total = result.lines.filter((line) => line.status !== "Cancelled").length;
  const trackingUrl = typeof window !== "undefined" ? window.location.href : "";
  const maskedName =
    result.customerName.trim().split(/\s+/).map((part, index) => (index === 0 ? part : `${part.slice(0, 1)}.`)).join(" ");

  return (
    <Box sx={{ maxWidth: 640, mx: "auto", p: { xs: 2, sm: 3 } }}>
      <Stack spacing={2}>
        <Stack spacing={0.25} sx={{ textAlign: "center" }}>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>{settings?.storeName ?? "Laundry Ops"}</Typography>
          <Typography variant="body2" color="text.secondary">Customer self-tracking</Typography>
        </Stack>
        <Box sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 2.5, bgcolor: "background.paper" }}>
          <Stack spacing={1.5}>
            <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "flex-start" }}>
              <Box>
                <Typography variant="caption" color="text.secondary">Order</Typography>
                <Typography variant="h6" sx={{ fontWeight: 800 }}>{result.orderNumber}</Typography>
                <Typography variant="body2">{maskedName}</Typography>
              </Box>
              <Stack spacing={0.5} sx={{ alignItems: "flex-end" }}>
                <Chip label={result.status} color={result.status === "Fulfilled" ? "success" : result.status === "Cancelled" ? "default" : "primary"} />
                {result.dueAt ? (
                  <Chip
                    size="small"
                    variant="outlined"
                    color={overdue ? "error" : "default"}
                    label={`${overdue ? "Past due" : "Ready by"} ${formatDateTime(result.dueAt)}`}
                  />
                ) : null}
              </Stack>
            </Stack>
            <Divider />
            <Stack spacing={0.5}>
              <Typography variant="subtitle2">Progress</Typography>
              <Typography variant="body2" color="text.secondary">{done} of {total} line(s) ready or claimed</Typography>
              {result.lines.map((line) => (
                <Stack key={line.id} direction="row" spacing={1} sx={{ justifyContent: "space-between", alignItems: "center" }}>
                  <Typography variant="body2">{line.count} × {line.description}</Typography>
                  <Chip size="small" variant="outlined" label={line.status} color={line.status === "Cancelled" ? "default" : isLineOverdue({ status: line.status }) ? "error" : line.status === "Ready" || line.status === "Claimed" ? "success" : "default"} />
                </Stack>
              ))}
            </Stack>
            {result.garments.length > 0 ? (
              <>
                <Divider />
                <Typography variant="subtitle2">Garments</Typography>
                {result.garments.map((garment) => (
                  <Box key={garment.id}>
                    <Stack direction="row" spacing={1} sx={{ justifyContent: "space-between" }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{garment.tagCode}</Typography>
                      <Chip size="small" variant="outlined" label={garment.status} />
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      {garment.description}
                      {[garment.color, garment.size].filter(Boolean).length > 0 ? ` · ${[garment.color, garment.size].filter(Boolean).join(" / ")}` : ""}
                    </Typography>
                    {garment.issues.map((issue, index) => (
                      <Typography key={index} variant="caption" color="warning.main" sx={{ display: "block" }}>
                        {issue.type}: {issue.note} ({issue.status})
                      </Typography>
                    ))}
                  </Box>
                ))}
              </>
            ) : null}
            {result.trackingToken ? (
              <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", pt: 1 }}>
                <QrCodeSvg value={trackingUrl} size={72} />
                <Typography variant="caption" color="text.secondary">
                  Save or share this page to check status. Contact the store if you have questions about your order.
                </Typography>
              </Stack>
            ) : null}
          </Stack>
        </Box>
        <Typography variant="caption" color="text.secondary" sx={{ textAlign: "center" }}>
          <Link href={"/modules/laundry" as Route}>Store staff login</Link>
        </Typography>
      </Stack>
    </Box>
  );
}
