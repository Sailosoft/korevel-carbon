import { laundryDb } from "../../../db/database";
import type { Machine, MachineMaintenanceLog } from "../../../db/types";
import { ID_PREFIX, newId } from "../../../lib/ids";
import { normalizeCode, requiredText } from "../../../lib/validation";
import { assertPermission, resolveActor } from "../../auth/services/actor";
import { recordActivity } from "../../audit/services/activityService";
import { recordOrderEvent } from "../../orders/services/orderEventService";

export type MachineInput = {
  id?: string;
  name: string;
  code: string;
  type: Machine["type"];
  capacityLabel: string;
  status: Machine["status"];
  nextMaintenanceAt: string | null;
  notes: string;
};

export async function saveMachine(input: MachineInput): Promise<Machine> {
  await assertPermission("machines.manage");
  const name = requiredText(input.name, "Machine name");
  const code = requiredText(input.code, "Machine code").toUpperCase();
  const codeKey = normalizeCode(code);
  const all = await laundryDb.machines.toArray();
  if (all.some((machine) => machine.codeKey === codeKey && machine.id !== input.id)) {
    throw new Error(`Machine code ${code} is already in use.`);
  }
  const now = new Date().toISOString();
  if (input.id) {
    const existing = await laundryDb.machines.get(input.id);
    if (!existing || existing.deletedAt !== null) throw new Error("This machine no longer exists.");
    const next: Machine = {
      ...existing,
      name,
      code,
      codeKey,
      type: input.type,
      capacityLabel: input.capacityLabel.trim(),
      status: input.status,
      nextMaintenanceAt: input.nextMaintenanceAt,
      notes: input.notes.trim(),
      updatedAt: now,
    };
    await laundryDb.machines.put(next);
    return next;
  }
  const created: Machine = {
    id: newId(ID_PREFIX.machine),
    name,
    code,
    codeKey,
    type: input.type,
    capacityLabel: input.capacityLabel.trim(),
    status: input.status,
    lastMaintenanceAt: null,
    nextMaintenanceAt: input.nextMaintenanceAt,
    notes: input.notes.trim(),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await laundryDb.machines.add(created);
  await recordActivity({
    module: "Machines",
    entityType: "machine",
    entityId: created.id,
    action: "Created",
    summary: `Machine ${created.name} created.`,
  });
  return created;
}

export async function archiveMachine(id: string): Promise<void> {
  await assertPermission("machines.manage");
  const machine = await laundryDb.machines.get(id);
  if (!machine || machine.deletedAt !== null) throw new Error("This machine no longer exists.");
  const active = (await laundryDb.orderMachines.where("machineId").equals(id).toArray()).filter(
    (assignment) => assignment.releasedAt === null,
  );
  if (active.length > 0) throw new Error("Release this machine from active orders before archiving.");
  const now = new Date().toISOString();
  await laundryDb.machines.put({
    ...machine,
    codeKey: `DELETED-${machine.id}-${machine.codeKey ?? machine.code}`,
    status: "Retired",
    deletedAt: now,
    updatedAt: now,
  });
}

export async function addMaintenanceLog(input: {
  machineId: string;
  type: MachineMaintenanceLog["type"];
  notes: string;
  costMinor: number;
  performedAt: string;
  nextDueAt: string | null;
}): Promise<MachineMaintenanceLog> {
  await assertPermission("machines.manage");
  const machine = await laundryDb.machines.get(input.machineId);
  if (!machine || machine.deletedAt !== null) throw new Error("This machine no longer exists.");
  const actor = await resolveActor();
  const now = new Date().toISOString();
  const log: MachineMaintenanceLog = {
    id: newId(ID_PREFIX.machineLog),
    machineId: machine.id,
    type: input.type,
    notes: input.notes.trim(),
    costMinor: Math.max(0, Math.round(input.costMinor)),
    performedAt: input.performedAt || now,
    performedByActorId: actor.id,
    performedByActorName: actor.name,
    nextDueAt: input.nextDueAt,
    createdAt: now,
  };
  await laundryDb.transaction("rw", laundryDb.machines, laundryDb.machineMaintenanceLogs, async () => {
    await laundryDb.machineMaintenanceLogs.add(log);
    await laundryDb.machines.put({
      ...machine,
      lastMaintenanceAt: log.performedAt,
      nextMaintenanceAt: input.nextDueAt ?? machine.nextMaintenanceAt,
      updatedAt: now,
    });
  });
  await recordActivity({
    module: "Machines",
    entityType: "machine",
    entityId: machine.id,
    action: "Maintenance",
    summary: `${input.type} logged for ${machine.name}.`,
  });
  return log;
}

export async function assignMachinesToOrder(orderId: string, machineIds: string[]): Promise<void> {
  await assertPermission("orders.manage");
  const unique = Array.from(new Set(machineIds));
  const order = await laundryDb.orders.get(orderId);
  if (!order || order.deletedAt !== null) throw new Error("This order no longer exists.");
  if (order.status === "Cancelled" || order.status === "Refunded") {
    throw new Error("Machines cannot be assigned to cancelled or refunded orders.");
  }
  const now = new Date().toISOString();
  await laundryDb.transaction(
    "rw",
    laundryDb.orderMachines,
    laundryDb.machines,
    laundryDb.orders,
    async () => {
      const existing = (await laundryDb.orderMachines.where("orderId").equals(orderId).toArray()).filter(
        (assignment) => assignment.releasedAt === null,
      );
      for (const assignment of existing) {
        if (!unique.includes(assignment.machineId)) {
          await laundryDb.orderMachines.put({ ...assignment, releasedAt: now });
        }
      }
      const currentIds = new Set(existing.map((assignment) => assignment.machineId));
      for (const machineId of unique) {
        const machine = await laundryDb.machines.get(machineId);
        if (!machine || machine.deletedAt !== null) throw new Error("A selected machine no longer exists.");
        if (machine.status === "Retired") throw new Error(`${machine.name} is retired.`);
        if (machine.status === "Maintenance") throw new Error(`${machine.name} is under maintenance.`);
        if (currentIds.has(machineId)) continue;
        const activeAssignments = (await laundryDb.orderMachines.where("machineId").equals(machineId).toArray())
          .filter((assignment) => assignment.releasedAt === null && assignment.orderId !== orderId);
        if (activeAssignments.length > 0) throw new Error(`${machine.name} is already assigned to another order.`);
        await laundryDb.orderMachines.add({
          id: newId(ID_PREFIX.orderMachine),
          orderId,
          machineId,
          assignedAt: now,
          releasedAt: null,
        });
      }
    },
  );
  await recordOrderEvent(
    orderId,
    "MachineAssigned",
    unique.length === 0 ? "Machines released." : `${unique.length} machine(s) assigned.`,
  );
}

export async function releaseOrderMachines(orderId: string): Promise<void> {
  const now = new Date().toISOString();
  const assignments = await laundryDb.orderMachines.where("orderId").equals(orderId).toArray();
  for (const assignment of assignments) {
    if (assignment.releasedAt === null) {
      await laundryDb.orderMachines.put({ ...assignment, releasedAt: now });
    }
  }
}
