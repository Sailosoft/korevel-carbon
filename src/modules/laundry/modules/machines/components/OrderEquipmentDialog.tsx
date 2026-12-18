"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { laundryDb } from "../../../db/database";
import { FormDialog } from "../../../shared/components/FormDialog";
import { useUiStore } from "../../../stores/uiStore";
import { assignMachinesToOrder } from "../services/machineService";

export function OrderEquipmentDialog({
  open,
  orderId,
  onClose,
}: {
  open: boolean;
  orderId: string;
  onClose: () => void;
}) {
  const notify = useUiStore((state) => state.notify);
  const [selectedIds, setSelectedIds] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const data = useLiveQuery(async () => {
    if (!open) return null;
    const [machines, assignments, orders] = await Promise.all([
      laundryDb.machines.toArray(),
      laundryDb.orderMachines.toArray(),
      laundryDb.orders.toArray(),
    ]);
    const activeAssignments = assignments.filter((assignment) => assignment.releasedAt === null);
    const ordersById = new Map(orders.map((order) => [order.id, order]));
    const current = activeAssignments.filter((assignment) => assignment.orderId === orderId).map((assignment) => assignment.machineId);
    const machinesById = new Map(machines.map((machine) => [machine.id, machine]));
    const otherUse = new Map<string, string | null>();
    for (const assignment of activeAssignments) {
      if (assignment.orderId === orderId) continue;
      otherUse.set(assignment.machineId, ordersById.get(assignment.orderId)?.orderNumber ?? "another order");
    }
    return {
      machines: machines.filter((machine) => machine.deletedAt === null).sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name)),
      machinesById,
      current,
      otherUse,
    };
  }, [open, orderId]);

  const [previousOpen, setPreviousOpen] = useState(open);
  if (previousOpen !== open) {
    setPreviousOpen(open);
    if (open) {
      setError(null);
      setSelectedIds(null);
    }
  }
  const effectiveSelectedIds = selectedIds ?? data?.current ?? [];

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await assignMachinesToOrder(orderId, effectiveSelectedIds);
      notify("Equipment updated.", "success");
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title="Assign equipment"
      description="Optional: reserve washers, dryers or presses for this order. In-use machines cannot be double-booked."
      error={error}
      busy={saving}
      confirmLabel="Save equipment"
      onConfirm={handleSave}
      maxWidth="sm"
    >
      <Stack spacing={0.5}>
        {(data?.machines ?? []).map((machine) => {
          const otherOrder = data?.otherUse.get(machine.id);
          const disabled =
            otherOrder !== undefined ||
            machine.status === "Retired" ||
            machine.status === "Maintenance";
          return (
            <FormControlLabel
              key={machine.id}
              control={
                <Checkbox
                  checked={effectiveSelectedIds.includes(machine.id)}
                  disabled={disabled}
                  onChange={(event) =>
                    setSelectedIds(
                      event.target.checked
                        ? [...effectiveSelectedIds, machine.id]
                        : effectiveSelectedIds.filter((id) => id !== machine.id),
                    )
                  }
                />
              }
              label={
                <Stack spacing={0}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {machine.name} · {machine.type} {machine.capacityLabel ? `(${machine.capacityLabel})` : ""}
                  </Typography>
                  <Typography variant="caption" color={disabled ? "error.main" : "text.secondary"}>
                    {otherOrder !== undefined
                      ? `In use by ${otherOrder}`
                      : machine.status !== "Available"
                        ? machine.status
                        : "Available"}
                  </Typography>
                </Stack>
              }
            />
          );
        })}
        {data && data.machines.length === 0 ? (
          <Typography variant="body2" color="text.secondary">No machines registered yet.</Typography>
        ) : null}
      </Stack>
    </FormDialog>
  );
}
