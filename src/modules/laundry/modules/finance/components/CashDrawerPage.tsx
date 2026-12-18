"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useLiveQuery } from "dexie-react-hooks";
import PrintOutlinedIcon from "@mui/icons-material/PrintOutlined";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { laundryDb } from "../../../db/database";
import type { CashMovement } from "../../../db/types";
import { useNow } from "../../../hooks/useNow";
import { formatDateTime } from "../../../lib/format";
import { formatMoney, parseMoneyToMinor } from "../../../lib/money";
import { FormDialog } from "../../../shared/components/FormDialog";
import { PageHeader } from "../../../shared/components/PageHeader";
import { RequirePermission } from "../../../shared/components/RequirePermission";
import { SectionCard } from "../../../shared/components/SectionCard";
import { StatCard } from "../../../shared/components/StatCard";
import { useUiStore } from "../../../stores/uiStore";
import { usePermission } from "../../auth/hooks/useAuth";
import {
  addCashMovement,
  closeCashDrawer,
  computeDrawerSnapshot,
  loadDrawerData,
  openCashDrawer,
} from "../services/financeService";

export function CashDrawerPage() {
  const notify = useUiStore((state) => state.notify);
  const canManage = usePermission("finance.drawer");
  const now = useNow(15_000);
  const [openDialog, setOpenDialog] = useState(false);
  const [closeDialog, setCloseDialog] = useState(false);
  const [movementDialog, setMovementDialog] = useState(false);
  const [float, setFloat] = useState("0.00");
  const [counted, setCounted] = useState("");
  const [notes, setNotes] = useState("");
  const [movementType, setMovementType] = useState<CashMovement["type"]>("CashIn");
  const [movementAmount, setMovementAmount] = useState("");
  const [movementReason, setMovementReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const data = useLiveQuery(async () => {
    const [sessions, drawerData] = await Promise.all([
      laundryDb.cashDrawerSessions.toArray(),
      loadDrawerData(),
    ]);
    return {
      sessions: sessions.sort((a, b) => b.openedAt.localeCompare(a.openedAt)),
      drawerData,
    };
  }, []);

  const openSession = data?.sessions.find((session) => session.status === "Open") ?? null;
  const liveSummary = useMemo(() => {
    if (!data || !openSession) return null;
    return computeDrawerSnapshot({ session: openSession, asOf: now, data: data.drawerData });
  }, [data, openSession, now]);

  const openMovements = (data?.drawerData.cashMovements ?? []).filter(
    (movement) => movement.sessionId === openSession?.id,
  );

  const run = async (action: () => Promise<unknown>, message: string, after?: () => void) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      notify(message, "success");
      after?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const countedMinor = useMemo(() => {
    try {
      return counted.trim() === "" ? NaN : parseMoneyToMinor(counted, "Counted cash");
    } catch {
      return NaN;
    }
  }, [counted]);
  const previewVariance =
    liveSummary && Number.isFinite(countedMinor) ? countedMinor - liveSummary.expectedCashMinor : null;

  return (
    <RequirePermission permission="finance.drawer">
      <Stack spacing={{ xs: 2, sm: 3 }}>
        <PageHeader
          title="Cash Drawer"
          subtitle="Open/close sessions, record cash in/out, and generate end-of-day Z-reports."
        />
        {error ? <Typography color="error" variant="body2">{error}</Typography> : null}
        {openSession && liveSummary ? (
          <>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ justifyContent: "space-between", alignItems: { xs: "stretch", sm: "center" } }}>
              <Stack spacing={0.25}>
                <Typography variant="h6">Open session</Typography>
                <Typography variant="caption" color="text.secondary">
                  Opened {formatDateTime(openSession.openedAt)} by {openSession.openedByActorName}
                </Typography>
              </Stack>
              <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
                {canManage ? (
                  <>
                    <Button variant="outlined" onClick={() => { setMovementType("CashIn"); setMovementAmount(""); setMovementReason(""); setError(null); setMovementDialog(true); }}>
                      Cash in / out
                    </Button>
                    <Button variant="contained" color="warning" onClick={() => { setCounted(""); setNotes(""); setError(null); setCloseDialog(true); }}>
                      Close &amp; count drawer
                    </Button>
                  </>
                ) : null}
              </Stack>
            </Stack>
            <Grid container spacing={{ xs: 2, sm: 3 }}>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}><StatCard label="Opening float" value={formatMoney(openSession.openingFloatMinor)} hint="Cash at open" accent="#0f766e" /></Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}><StatCard label="Cash collected" value={formatMoney(liveSummary.paymentsByMethod.Cash ?? 0)} hint="Captured cash payments" accent="#0369a1" /></Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}><StatCard label="Cash out" value={formatMoney(liveSummary.cashRefundsMinor + liveSummary.cashExpensesMinor + Math.max(0, -liveSummary.manualCashNetMinor))} hint="Refunds + expenses + cash out" accent="#b45309" /></Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}><StatCard label="Expected cash" value={formatMoney(liveSummary.expectedCashMinor)} hint="System computed" accent="#6d28d9" /></Grid>
            </Grid>
            <SectionCard sx={{ p: 2.5 }}>
              <Stack spacing={1}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Non-cash collected</Typography>
                <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
                  {Object.entries(liveSummary.paymentsByMethod)
                    .filter(([method]) => method !== "Cash")
                    .map(([method, amount]) => (
                      <Chip key={method} label={`${method}: ${formatMoney(amount)}`} variant="outlined" />
                    ))}
                  {Object.keys(liveSummary.paymentsByMethod).filter((method) => method !== "Cash").length === 0 ? (
                    <Typography variant="body2" color="text.secondary">No non-cash payments in this session.</Typography>
                  ) : null}
                </Stack>
                <Typography variant="caption" color="text.secondary">
                  Cash sales {formatMoney(liveSummary.paymentsByMethod.Cash ?? 0)} · cash refunds {formatMoney(liveSummary.cashRefundsMinor)} · cash expenses {formatMoney(liveSummary.cashExpensesMinor)} · package cash {formatMoney(liveSummary.packageCashMinor)} · subscription cash {formatMoney(liveSummary.subscriptionCashMinor)} · manual net {formatMoney(liveSummary.manualCashNetMinor)}
                </Typography>
              </Stack>
            </SectionCard>
            <SectionCard sx={{ p: 0, overflow: "hidden" }}>
              <Stack sx={{ p: 2 }}><Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Cash movements this session</Typography></Stack>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>When</TableCell>
                      <TableCell>Type</TableCell>
                      <TableCell align="right">Amount</TableCell>
                      <TableCell>Reason</TableCell>
                      <TableCell>Actor</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {openMovements.map((movement) => (
                      <TableRow key={movement.id}>
                        <TableCell>{formatDateTime(movement.createdAt)}</TableCell>
                        <TableCell>{movement.type}</TableCell>
                        <TableCell align="right">{formatMoney(movement.amountMinor)}</TableCell>
                        <TableCell>{movement.reason}</TableCell>
                        <TableCell>{movement.actorName}</TableCell>
                      </TableRow>
                    ))}
                    {openMovements.length === 0 ? (
                      <TableRow><TableCell colSpan={5}><Typography variant="body2" color="text.secondary">No manual cash movements.</Typography></TableCell></TableRow>
                    ) : null}
                  </TableBody>
                </Table>
              </TableContainer>
            </SectionCard>
          </>
        ) : (
          <SectionCard sx={{ p: 3 }}>
            <Stack spacing={2} sx={{ alignItems: "flex-start" }}>
              <Typography variant="h6">No open drawer session</Typography>
              <Typography variant="body2" color="text.secondary">
                Open a session to start tracking opening float, cash sales, cash refunds, expenses, and end-of-day counts.
              </Typography>
              {canManage ? (
                <Button variant="contained" onClick={() => { setFloat("0.00"); setNotes(""); setError(null); setOpenDialog(true); }}>
                  Open cash drawer
                </Button>
              ) : null}
            </Stack>
          </SectionCard>
        )}

        <Typography variant="h6" sx={{ mt: 1 }}>Session history</Typography>
        <SectionCard sx={{ p: 0, overflow: "hidden" }}>
          <TableContainer sx={{ maxHeight: 420 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>Opened</TableCell>
                  <TableCell>Closed</TableCell>
                  <TableCell align="right">Expected</TableCell>
                  <TableCell align="right">Counted</TableCell>
                  <TableCell align="right">Variance</TableCell>
                  <TableCell align="right">Z-report</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(data?.sessions ?? []).filter((session) => session.status === "Closed").map((session) => (
                  <TableRow key={session.id}>
                    <TableCell>
                      <Typography variant="body2">{formatDateTime(session.openedAt)}</Typography>
                      <Typography variant="caption" color="text.secondary">{session.openedByActorName}</Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{formatDateTime(session.closedAt)}</Typography>
                      <Typography variant="caption" color="text.secondary">{session.closedByActorName ?? ""}</Typography>
                    </TableCell>
                    <TableCell align="right">{formatMoney(session.expectedCashMinor ?? 0)}</TableCell>
                    <TableCell align="right">{formatMoney(session.countedCashMinor ?? 0)}</TableCell>
                    <TableCell align="right">
                      <Typography color={(session.varianceMinor ?? 0) === 0 ? "success.main" : (session.varianceMinor ?? 0) > 0 ? "info.main" : "error.main"} sx={{ fontWeight: 700 }}>
                        {formatMoney(session.varianceMinor ?? 0)}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        component={Link}
                        href={`/modules/laundry/print/z-report/${session.id}?auto=1` as Route}
                        startIcon={<PrintOutlinedIcon />}
                      >
                        Print
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {data && data.sessions.filter((session) => session.status === "Closed").length === 0 ? (
                  <TableRow><TableCell colSpan={6}><Typography variant="body2" color="text.secondary">No closed sessions yet.</Typography></TableCell></TableRow>
                ) : null}
              </TableBody>
            </Table>
          </TableContainer>
        </SectionCard>

        <FormDialog
          open={openDialog}
          onClose={() => setOpenDialog(false)}
          title="Open cash drawer"
          error={error}
          busy={busy}
          confirmLabel="Open drawer"
          onConfirm={() =>
            run(async () => {
              await openCashDrawer(parseMoneyToMinor(float, "Opening float"), notes);
            }, "Cash drawer opened.", () => setOpenDialog(false))
          }
          maxWidth="xs"
        >
          <TextField label="Opening float (PHP)" size="small" fullWidth value={float} onChange={(e) => setFloat(e.target.value)} slotProps={{ htmlInput: { inputMode: "decimal" } }} />
          <TextField label="Notes" size="small" fullWidth value={notes} onChange={(e) => setNotes(e.target.value)} />
        </FormDialog>

        <FormDialog
          open={movementDialog}
          onClose={() => setMovementDialog(false)}
          title="Cash in / out"
          error={error}
          busy={busy}
          confirmLabel="Record movement"
          onConfirm={() =>
            run(async () => {
              if (!openSession) throw new Error("No open drawer.");
              await addCashMovement({ sessionId: openSession.id, type: movementType, amountMinor: parseMoneyToMinor(movementAmount, "Amount"), reason: movementReason });
            }, "Cash movement recorded.", () => setMovementDialog(false))
          }
          maxWidth="xs"
        >
          <TextField select slotProps={{ select: { native: true } }} label="Type" size="small" fullWidth value={movementType} onChange={(e) => setMovementType(e.target.value as CashMovement["type"])}>
            <option value="CashIn">Cash in (pay-in)</option>
            <option value="CashOut">Cash out (drop / payout)</option>
          </TextField>
          <TextField label="Amount (PHP)" size="small" fullWidth value={movementAmount} onChange={(e) => setMovementAmount(e.target.value)} slotProps={{ htmlInput: { inputMode: "decimal" } }} />
          <TextField label="Reason" size="small" fullWidth value={movementReason} onChange={(e) => setMovementReason(e.target.value)} />
        </FormDialog>

        <FormDialog
          open={closeDialog}
          onClose={() => setCloseDialog(false)}
          title="Close & count drawer"
          description="Enter the physical cash count. Expected cash is computed from this session."
          error={error}
          busy={busy}
          confirmLabel="Close session"
          onConfirm={() =>
            run(async () => {
              if (!openSession) throw new Error("No open drawer.");
              await closeCashDrawer({ sessionId: openSession.id, countedCashMinor: parseMoneyToMinor(counted, "Counted cash"), notes });
            }, "Cash drawer closed. Z-report is ready.", () => setCloseDialog(false))
          }
          maxWidth="xs"
        >
          <Typography variant="body2">Expected cash: <strong>{formatMoney(liveSummary?.expectedCashMinor ?? 0)}</strong></Typography>
          <TextField label="Counted cash (PHP)" size="small" fullWidth value={counted} onChange={(e) => setCounted(e.target.value)} helperText={previewVariance === null ? "Enter physical cash count" : `Variance: ${formatMoney(previewVariance)}`} slotProps={{ htmlInput: { inputMode: "decimal" } }} />
          <TextField label="Closing notes" size="small" fullWidth value={notes} onChange={(e) => setNotes(e.target.value)} />
        </FormDialog>
      </Stack>
    </RequirePermission>
  );
}
