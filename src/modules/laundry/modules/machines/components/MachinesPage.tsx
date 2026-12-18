"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import BuildOutlinedIcon from "@mui/icons-material/BuildOutlined";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import FormControl from "@mui/material/FormControl";
import Grid from "@mui/material/Grid";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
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
import type { Machine } from "../../../db/types";
import { formatDate } from "../../../lib/format";
import { useNow } from "../../../hooks/useNow";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { FormDialog } from "../../../shared/components/FormDialog";
import { PageHeader } from "../../../shared/components/PageHeader";
import { RequirePermission } from "../../../shared/components/RequirePermission";
import { SectionCard } from "../../../shared/components/SectionCard";
import { useUiStore } from "../../../stores/uiStore";
import { usePermission } from "../../auth/hooks/useAuth";
import { addMaintenanceLog, archiveMachine, saveMachine } from "../services/machineService";

type MachineForm = {
  id?: string;
  name: string;
  code: string;
  type: Machine["type"];
  capacityLabel: string;
  status: Machine["status"];
  nextMaintenanceAt: string;
  notes: string;
};

type MaintenanceForm = {
  machineId: string;
  type: "Preventive" | "Repair" | "Inspection";
  notes: string;
  cost: string;
  performedAt: string;
  nextDueAt: string;
};

function toDateInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function fromDateInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function MachinesPage() {
  const notify = useUiStore((state) => state.notify);
  const canManage = usePermission("machines.manage");
  const now = useNow(60_000);
  const [form, setForm] = useState<MachineForm | null>(null);
  const [maintenance, setMaintenance] = useState<MaintenanceForm | null>(null);
  const [archiving, setArchiving] = useState<Machine | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const data = useLiveQuery(async () => {
    const [machines, assignments, orders, logs] = await Promise.all([
      laundryDb.machines.toArray(),
      laundryDb.orderMachines.toArray(),
      laundryDb.orders.toArray(),
      laundryDb.machineMaintenanceLogs.toArray(),
    ]);
    const ordersById = new Map(orders.map((order) => [order.id, order]));
    return {
      machines: machines
        .filter((machine) => machine.deletedAt === null)
        .sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name)),
      activeOrderByMachine: new Map(
        assignments
          .filter((assignment) => assignment.releasedAt === null)
          .map((assignment) => [assignment.machineId, ordersById.get(assignment.orderId) ?? null]),
      ),
      logs,
    };
  }, []);

  const handleSave = async () => {
    if (!form || saving) return;
    setSaving(true);
    setError(null);
    try {
      await saveMachine({
        id: form.id,
        name: form.name,
        code: form.code,
        type: form.type,
        capacityLabel: form.capacityLabel,
        status: form.status,
        nextMaintenanceAt: fromDateInput(form.nextMaintenanceAt),
        notes: form.notes,
      });
      notify(form.id ? "Machine updated." : "Machine registered.", "success");
      setForm(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  const handleMaintenance = async () => {
    if (!maintenance || saving) return;
    setSaving(true);
    setError(null);
    try {
      await addMaintenanceLog({
        machineId: maintenance.machineId,
        type: maintenance.type,
        notes: maintenance.notes,
        costMinor: Math.round(Number(maintenance.cost || 0) * 100),
        performedAt: fromDateInput(maintenance.performedAt) ?? new Date().toISOString(),
        nextDueAt: fromDateInput(maintenance.nextDueAt),
      });
      notify("Maintenance logged.", "success");
      setMaintenance(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <RequirePermission permission="machines.view">
      <Stack spacing={{ xs: 2, sm: 3 }}>
        <PageHeader
          title="Machines & Equipment"
          subtitle="Register washers, dryers and presses; track capacity, maintenance due dates and active order assignments."
          actions={
            canManage ? (
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() =>
                  setForm({
                    name: "",
                    code: "",
                    type: "Washer",
                    capacityLabel: "",
                    status: "Available",
                    nextMaintenanceAt: "",
                    notes: "",
                  })
                }
              >
                Add machine
              </Button>
            ) : null
          }
        />
        <SectionCard sx={{ p: 0, overflow: "hidden" }}>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Machine</TableCell>
                  <TableCell>Type / capacity</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Current order</TableCell>
                  <TableCell>Next maintenance</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(data?.machines ?? []).map((machine) => {
                  const activeOrder = data?.activeOrderByMachine.get(machine.id);
                  const maintenanceDue =
                    machine.nextMaintenanceAt !== null &&
                    new Date(machine.nextMaintenanceAt).getTime() < now.getTime();
                  return (
                    <TableRow key={machine.id}>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{machine.name}</Typography>
                        <Typography variant="caption" color="text.secondary">{machine.code}</Typography>
                      </TableCell>
                      <TableCell>{machine.type}{machine.capacityLabel ? ` · ${machine.capacityLabel}` : ""}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap", rowGap: 0.5 }}>
                          <Chip size="small" label={machine.status} color={machine.status === "Available" ? "success" : machine.status === "Maintenance" ? "warning" : "default"} variant="outlined" />
                          {activeOrder ? <Chip size="small" label="In use" color="primary" /> : null}
                        </Stack>
                      </TableCell>
                      <TableCell>{activeOrder ? activeOrder.orderNumber : "—"}</TableCell>
                      <TableCell>
                        {machine.nextMaintenanceAt ? (
                          <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                            <Typography variant="body2">{formatDate(machine.nextMaintenanceAt)}</Typography>
                            {maintenanceDue ? <Chip size="small" color="error" label="Due" /> : null}
                          </Stack>
                        ) : "—"}
                      </TableCell>
                      <TableCell align="right">
                        {canManage ? (
                          <>
                            <Button
                              size="small"
                              startIcon={<BuildOutlinedIcon />}
                              onClick={() =>
                                setMaintenance({
                                  machineId: machine.id,
                                  type: "Preventive",
                                  notes: "",
                                  cost: "",
                                  performedAt: toDateInput(new Date().toISOString()),
                                  nextDueAt: toDateInput(machine.nextMaintenanceAt),
                                })
                              }
                            >
                              Log service
                            </Button>
                            <Button
                              size="small"
                              startIcon={<EditOutlinedIcon />}
                              onClick={() =>
                                setForm({
                                  id: machine.id,
                                  name: machine.name,
                                  code: machine.code,
                                  type: machine.type,
                                  capacityLabel: machine.capacityLabel,
                                  status: machine.status,
                                  nextMaintenanceAt: toDateInput(machine.nextMaintenanceAt),
                                  notes: machine.notes,
                                })
                              }
                            >
                              Edit
                            </Button>
                            <Button size="small" color="error" startIcon={<DeleteOutlineIcon />} onClick={() => setArchiving(machine)}>
                              Archive
                            </Button>
                          </>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {data && data.machines.length === 0 ? (
                  <TableRow><TableCell colSpan={6}><Typography variant="body2" color="text.secondary">No machines registered.</Typography></TableCell></TableRow>
                ) : null}
              </TableBody>
            </Table>
          </TableContainer>
        </SectionCard>

        <FormDialog
          open={form !== null}
          onClose={() => setForm(null)}
          title={form?.id ? "Edit machine" : "Add machine"}
          error={error}
          busy={saving}
          confirmLabel="Save machine"
          onConfirm={handleSave}
          maxWidth="sm"
        >
          {form ? (
            <Stack spacing={2}>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 8 }}>
                  <TextField label="Name" size="small" fullWidth value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </Grid>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField label="Code" size="small" fullWidth value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
                </Grid>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel id="machine-type-label">Type</InputLabel>
                    <Select labelId="machine-type-label" label="Type" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as Machine["type"] })}>
                      <MenuItem value="Washer">Washer</MenuItem>
                      <MenuItem value="Dryer">Dryer</MenuItem>
                      <MenuItem value="Press">Press</MenuItem>
                      <MenuItem value="Other">Other</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField label="Capacity" size="small" fullWidth value={form.capacityLabel} onChange={(e) => setForm({ ...form, capacityLabel: e.target.value })} />
                </Grid>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel id="machine-status-label">Status</InputLabel>
                    <Select labelId="machine-status-label" label="Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Machine["status"] })}>
                      <MenuItem value="Available">Available</MenuItem>
                      <MenuItem value="Maintenance">Maintenance</MenuItem>
                      <MenuItem value="Retired">Retired</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField label="Next maintenance" type="date" size="small" fullWidth value={form.nextMaintenanceAt} onChange={(e) => setForm({ ...form, nextMaintenanceAt: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
                </Grid>
                <Grid size={{ xs: 12 }}>
                  <TextField label="Notes" size="small" fullWidth multiline minRows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
                </Grid>
              </Grid>
            </Stack>
          ) : null}
        </FormDialog>

        <FormDialog
          open={maintenance !== null}
          onClose={() => setMaintenance(null)}
          title="Log maintenance"
          error={error}
          busy={saving}
          confirmLabel="Save log"
          onConfirm={handleMaintenance}
          maxWidth="sm"
        >
          {maintenance ? (
            <Stack spacing={2}>
              <FormControl fullWidth size="small">
                <InputLabel id="maint-type-label">Service type</InputLabel>
                <Select labelId="maint-type-label" label="Service type" value={maintenance.type} onChange={(e) => setMaintenance({ ...maintenance, type: e.target.value as MaintenanceForm["type"] })}>
                  <MenuItem value="Preventive">Preventive</MenuItem>
                  <MenuItem value="Repair">Repair</MenuItem>
                  <MenuItem value="Inspection">Inspection</MenuItem>
                </Select>
              </FormControl>
              <TextField label="Notes" size="small" fullWidth multiline minRows={2} value={maintenance.notes} onChange={(e) => setMaintenance({ ...maintenance, notes: e.target.value })} />
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField label="Cost (PHP)" size="small" fullWidth value={maintenance.cost} onChange={(e) => setMaintenance({ ...maintenance, cost: e.target.value })} slotProps={{ htmlInput: { inputMode: "decimal" } }} />
                <TextField label="Performed" type="date" size="small" fullWidth value={maintenance.performedAt} onChange={(e) => setMaintenance({ ...maintenance, performedAt: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
                <TextField label="Next due" type="date" size="small" fullWidth value={maintenance.nextDueAt} onChange={(e) => setMaintenance({ ...maintenance, nextDueAt: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
              </Stack>
            </Stack>
          ) : null}
        </FormDialog>

        <ConfirmDialog
          open={archiving !== null}
          onClose={() => setArchiving(null)}
          title="Archive machine"
          description={`Archive ${archiving?.name ?? "this machine"}? Release it from active orders first.`}
          confirmLabel="Archive"
          onConfirm={async () => {
            if (!archiving) return;
            await archiveMachine(archiving.id);
            notify("Machine archived.", "success");
          }}
        />
      </Stack>
    </RequirePermission>
  );
}
