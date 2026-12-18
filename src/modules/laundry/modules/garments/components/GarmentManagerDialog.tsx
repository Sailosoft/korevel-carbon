"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useLiveQuery } from "dexie-react-hooks";
import PrintOutlinedIcon from "@mui/icons-material/PrintOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import Grid from "@mui/material/Grid";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { laundryDb } from "../../../db/database";
import type { Garment, GarmentIssue, OrderLineStatus } from "../../../db/types";
import { formatDateTime } from "../../../lib/format";
import { useUiStore } from "../../../stores/uiStore";
import { QrCodeSvg } from "../../printing/components/Codes";
import {
  addGarmentIssue,
  ensureGarmentsForOrder,
  resolveGarmentIssue,
  updateGarment,
} from "../services/garmentService";

const STATUSES: OrderLineStatus[] = ["Received", "InProgress", "Ready", "Claimed", "Cancelled"];

type GarmentEdit = {
  id: string;
  description: string;
  color: string;
  brand: string;
  size: string;
  material: string;
  conditionNotes: string;
  defectNotes: string;
  stainNotes: string;
  careNotes: string;
  status: OrderLineStatus;
};

export function GarmentManagerDialog({
  open,
  orderId,
  trackingToken,
  onClose,
}: {
  open: boolean;
  orderId: string;
  trackingToken?: string;
  onClose: () => void;
}) {
  const notify = useUiStore((state) => state.notify);
  const [editing, setEditing] = useState<GarmentEdit | null>(null);
  const [issueGarment, setIssueGarment] = useState<Garment | null>(null);
  const [issueType, setIssueType] = useState<GarmentIssue["type"]>("Defect");
  const [issueNote, setIssueNote] = useState("");
  const [issueVisible, setIssueVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const data = useLiveQuery(async () => {
    const [order, lines, garments, issues] = await Promise.all([
      laundryDb.orders.get(orderId),
      laundryDb.orderLines.where("orderId").equals(orderId).toArray(),
      laundryDb.garments.where("orderId").equals(orderId).toArray(),
      laundryDb.garmentIssues.where("orderId").equals(orderId).toArray(),
    ]);
    return {
      order,
      lines: lines.filter((line) => line.deletedAt === null),
      garments: garments.filter((garment) => garment.deletedAt === null),
      issues,
    };
  }, [orderId]);

  if (!open) return null;

  const handleSaveEdit = async () => {
    if (!editing) return;
    setError(null);
    try {
      await updateGarment(editing.id, editing);
      notify("Garment updated.", "success");
      setEditing(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const handleAddIssue = async () => {
    if (!issueGarment) return;
    setError(null);
    try {
      await addGarmentIssue({ garmentId: issueGarment.id, type: issueType, note: issueNote, visibleToCustomer: issueVisible });
      notify("Garment issue logged.", "success");
      setIssueGarment(null);
      setIssueNote("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  return (
    <>
      <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
        <DialogTitle>Garments &amp; tags</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ justifyContent: "space-between" }}>
              <Typography variant="body2" color="text.secondary">
                {data?.garments.length ?? 0} tagged garment(s). Each tag has a scannable Code128 barcode and QR self-tracking link.
              </Typography>
              <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={async () => {
                    try {
                      const created = await ensureGarmentsForOrder(orderId);
                      notify(created.length > 0 ? `${created.length} tag(s) generated.` : "All service lines already have tags.", "success");
                    } catch (cause) {
                      notify(cause instanceof Error ? cause.message : String(cause), "error");
                    }
                  }}
                >
                  Generate missing tags
                </Button>
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<PrintOutlinedIcon />}
                  component={Link}
                  href={`/modules/laundry/print/tags/${orderId}?auto=1` as Route}
                  target="_blank"
                >
                  Print labels
                </Button>
              </Stack>
            </Stack>
            {(data?.lines ?? [])
              .filter((line) => line.lineType === "Service" && line.status !== "Cancelled")
              .map((line) => {
                const lineGarments = (data?.garments ?? []).filter((garment) => garment.orderLineId === line.id);
                return (
                  <Box key={line.id}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{line.description} · {lineGarments.length}/{line.count} tagged</Typography>
                    <Stack spacing={1} sx={{ mt: 1 }}>
                      {lineGarments.map((garment) => {
                        const trackingUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/modules/laundry/track/${trackingToken ?? orderId}?tag=${encodeURIComponent(garment.tagCode)}`;
                        const issues = (data?.issues ?? []).filter((issue) => issue.garmentId === garment.id);
                        return (
                          <Box key={garment.id} sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 1.5 }}>
                            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ justifyContent: "space-between" }}>
                              <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
                                <QrCodeSvg value={trackingUrl} size={56} />
                                <Box>
                                  <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 0.5 }}>
                                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{garment.tagCode}</Typography>
                                    <Chip size="small" label={garment.status} variant="outlined" />
                                  </Stack>
                                  <Typography variant="caption" color="text.secondary">
                                    {[garment.description, garment.color, garment.size, garment.brand].filter(Boolean).join(" · ")}
                                  </Typography>
                                  {garment.defectNotes ? <Typography variant="caption" component="span" sx={{ display: "block" }} color="warning.main">Defect: {garment.defectNotes}</Typography> : null}
                                  {garment.stainNotes ? <Typography variant="caption" component="span" sx={{ display: "block" }} color="warning.main">Stain: {garment.stainNotes}</Typography> : null}
                                  {garment.conditionNotes ? <Typography variant="caption" component="span" sx={{ display: "block" }} color="text.secondary">Condition: {garment.conditionNotes}</Typography> : null}
                                </Box>
                              </Stack>
                              <Stack spacing={0.5} sx={{ minWidth: 140 }}>
                                <Button size="small" onClick={() => setEditing({ ...garment })}>Edit details / notes</Button>
                                <Button size="small" onClick={() => { setIssueGarment(garment); setIssueType("Defect"); setIssueNote(""); setIssueVisible(false); }}>Add issue</Button>
                              </Stack>
                            </Stack>
                            {issues.length > 0 ? (
                              <Stack spacing={0.5} sx={{ mt: 1, pl: 1 }}>
                                {issues.map((issue) => (
                                  <Stack key={issue.id} direction="row" spacing={1} sx={{ justifyContent: "space-between", alignItems: "center" }}>
                                    <Typography variant="caption">
                                      <strong>{issue.type}</strong> ({issue.status}): {issue.note} {issue.visibleToCustomer ? "· customer visible" : "· internal"} · {issue.reportedByActorName} {formatDateTime(issue.createdAt)}
                                    </Typography>
                                    {issue.status === "Open" ? (
                                      <Button size="small" onClick={() => void resolveGarmentIssue(issue.id).then(() => notify("Issue resolved.", "success"))}>Resolve</Button>
                                    ) : null}
                                  </Stack>
                                ))}
                              </Stack>
                            ) : null}
                          </Box>
                        );
                      })}
                      {lineGarments.length === 0 ? (
                        <Typography variant="body2" color="text.secondary">No tags yet for this line.</Typography>
                      ) : null}
                    </Stack>
                  </Box>
                );
              })}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Close</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={editing !== null} onClose={() => setEditing(null)} fullWidth maxWidth="sm">
        <DialogTitle>Edit garment {editing?.id ? "" : ""}</DialogTitle>
        <DialogContent dividers>
          {editing ? (
            <Stack spacing={2}>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 6 }}><TextField label="Description" size="small" fullWidth value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></Grid>
                <Grid size={{ xs: 12, sm: 6 }}><TextField label="Color" size="small" fullWidth value={editing.color} onChange={(e) => setEditing({ ...editing, color: e.target.value })} /></Grid>
                <Grid size={{ xs: 12, sm: 4 }}><TextField label="Brand" size="small" fullWidth value={editing.brand} onChange={(e) => setEditing({ ...editing, brand: e.target.value })} /></Grid>
                <Grid size={{ xs: 12, sm: 4 }}><TextField label="Size" size="small" fullWidth value={editing.size} onChange={(e) => setEditing({ ...editing, size: e.target.value })} /></Grid>
                <Grid size={{ xs: 12, sm: 4 }}><TextField label="Material" size="small" fullWidth value={editing.material} onChange={(e) => setEditing({ ...editing, material: e.target.value })} /></Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel id="garment-status-label">Status</InputLabel>
                    <Select labelId="garment-status-label" label="Status" value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value as OrderLineStatus })}>
                      {STATUSES.map((status) => <MenuItem key={status} value={status}>{status}</MenuItem>)}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid size={{ xs: 12 }}><TextField label="Condition notes" size="small" fullWidth value={editing.conditionNotes} onChange={(e) => setEditing({ ...editing, conditionNotes: e.target.value })} /></Grid>
                <Grid size={{ xs: 12, sm: 6 }}><TextField label="Defect notes" size="small" fullWidth value={editing.defectNotes} onChange={(e) => setEditing({ ...editing, defectNotes: e.target.value })} /></Grid>
                <Grid size={{ xs: 12, sm: 6 }}><TextField label="Stain notes" size="small" fullWidth value={editing.stainNotes} onChange={(e) => setEditing({ ...editing, stainNotes: e.target.value })} /></Grid>
                <Grid size={{ xs: 12 }}><TextField label="Care notes" size="small" fullWidth value={editing.careNotes} onChange={(e) => setEditing({ ...editing, careNotes: e.target.value })} /></Grid>
              </Grid>
            </Stack>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditing(null)}>Cancel</Button>
          <Button variant="contained" onClick={() => void handleSaveEdit()}>Save garment</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={issueGarment !== null} onClose={() => setIssueGarment(null)} fullWidth maxWidth="xs">
        <DialogTitle>Add issue · {issueGarment?.tagCode}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <FormControl fullWidth size="small">
              <InputLabel id="issue-type-label">Issue type</InputLabel>
              <Select labelId="issue-type-label" label="Issue type" value={issueType} onChange={(e) => setIssueType(e.target.value as GarmentIssue["type"])}>
                {(["Defect", "Stain", "Damage", "Missing", "Other"] as GarmentIssue["type"][]).map((type) => (
                  <MenuItem key={type} value={type}>{type}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField label="Note" size="small" fullWidth multiline minRows={2} value={issueNote} onChange={(e) => setIssueNote(e.target.value)} />
            <FormControlLabel control={<Checkbox checked={issueVisible} onChange={(e) => setIssueVisible(e.target.checked)} />} label="Visible to customer on tracking page" />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setIssueGarment(null)}>Cancel</Button>
          <Button variant="contained" onClick={() => void handleAddIssue()}>Add issue</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
