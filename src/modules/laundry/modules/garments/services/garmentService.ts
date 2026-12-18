import { laundryDb } from "../../../db/database";
import type { Garment, GarmentIssue, OrderLineStatus } from "../../../db/types";
import { ID_PREFIX, newId } from "../../../lib/ids";
import { resolveActor } from "../../auth/services/actor";
import { recordActivity } from "../../audit/services/activityService";
import { recordOrderEvent } from "../../orders/services/orderEventService";

function tagBase(orderNumber: string): string {
  return orderNumber.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

export async function ensureGarmentsForOrder(orderId: string): Promise<Garment[]> {
  const order = await laundryDb.orders.get(orderId);
  if (!order) return [];
  const lines = (
    await laundryDb.orderLines.where("orderId").equals(orderId).toArray()
  )
    .filter((line) => line.deletedAt === null && line.lineType === "Service" && line.status !== "Cancelled")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const existing = (
    await laundryDb.garments.where("orderId").equals(orderId).toArray()
  ).filter((garment) => garment.deletedAt === null);
  const allTagCodes = new Set((await laundryDb.garments.toArray()).map((garment) => garment.tagCode));
  const now = new Date().toISOString();
  const created: Garment[] = [];

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    const current = existing.filter((garment) => garment.orderLineId === line.id).length;
    const wanted = Math.max(0, Math.ceil(line.count));
    for (let piece = current + 1; piece <= wanted; piece += 1) {
      let tagCode = `${tagBase(order.orderNumber)}-${String(lineIndex + 1).padStart(2, "0")}-${String(piece).padStart(2, "0")}`;
      let suffix = 0;
      while (allTagCodes.has(tagCode)) {
        suffix += 1;
        tagCode = `${tagBase(order.orderNumber)}-${String(lineIndex + 1).padStart(2, "0")}-${String(piece).padStart(2, "0")}-${suffix}`;
      }
      allTagCodes.add(tagCode);
      const garment: Garment = {
        id: newId(ID_PREFIX.garment),
        orderId: order.id,
        orderLineId: line.id,
        tagCode,
        description: line.description,
        color: "",
        brand: "",
        size: "",
        material: "",
        conditionNotes: "",
        defectNotes: "",
        stainNotes: "",
        careNotes: "",
        status: line.status === "Claimed" ? "Claimed" : line.status === "Ready" ? "Ready" : line.status === "InProgress" ? "InProgress" : "Received",
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await laundryDb.garments.add(garment);
      created.push(garment);
    }
  }
  if (created.length > 0) {
    await recordOrderEvent(orderId, "GarmentsUpdated", `${created.length} garment tag(s) generated.`);
  }
  return created;
}

export async function syncGarmentsForLine(
  lineId: string,
  status: OrderLineStatus,
): Promise<void> {
  const garments = (
    await laundryDb.garments.where("orderLineId").equals(lineId).toArray()
  ).filter((garment) => garment.deletedAt === null);
  const now = new Date().toISOString();
  for (const garment of garments) {
    if (garment.status === status) continue;
    const patch: Partial<Garment> = { status, updatedAt: now };
    if (status === "InProgress" && !garment.status.startsWith("InProgress")) {
      if (!("startedAt" in garment)) {
        // timestamps live on lines; garment status tracks progress only
      }
    }
    await laundryDb.garments.put({ ...garment, ...patch });
  }
}

export type GarmentUpdateInput = {
  description?: string;
  color?: string;
  brand?: string;
  size?: string;
  material?: string;
  conditionNotes?: string;
  defectNotes?: string;
  stainNotes?: string;
  careNotes?: string;
  status?: OrderLineStatus;
};

export async function updateGarment(garmentId: string, input: GarmentUpdateInput): Promise<Garment> {
  const garment = await laundryDb.garments.get(garmentId);
  if (!garment || garment.deletedAt !== null) throw new Error("This garment no longer exists.");
  const next: Garment = {
    ...garment,
    description: input.description ?? garment.description,
    color: input.color ?? garment.color,
    brand: input.brand ?? garment.brand,
    size: input.size ?? garment.size,
    material: input.material ?? garment.material,
    conditionNotes: input.conditionNotes ?? garment.conditionNotes,
    defectNotes: input.defectNotes ?? garment.defectNotes,
    stainNotes: input.stainNotes ?? garment.stainNotes,
    careNotes: input.careNotes ?? garment.careNotes,
    status: input.status ?? garment.status,
    updatedAt: new Date().toISOString(),
  };
  await laundryDb.garments.put(next);
  await recordOrderEvent(garment.orderId, "GarmentsUpdated", `Garment ${garment.tagCode} updated.`);
  await recordActivity({
    module: "Garments",
    entityType: "garment",
    entityId: garment.id,
    action: "Updated",
    summary: `Garment ${garment.tagCode} updated.`,
  });
  return next;
}

export async function addGarmentIssue(input: {
  garmentId: string;
  type: GarmentIssue["type"];
  note: string;
  visibleToCustomer?: boolean;
}): Promise<GarmentIssue> {
  const garment = await laundryDb.garments.get(input.garmentId);
  if (!garment || garment.deletedAt !== null) throw new Error("This garment no longer exists.");
  const note = input.note.trim();
  if (note === "") throw new Error("Enter a note for the garment issue.");
  const actor = await resolveActor();
  const issue: GarmentIssue = {
    id: newId(ID_PREFIX.garmentIssue),
    garmentId: garment.id,
    orderId: garment.orderId,
    orderLineId: garment.orderLineId,
    type: input.type,
    note,
    status: "Open",
    visibleToCustomer: input.visibleToCustomer ?? false,
    reportedByActorId: actor.id,
    reportedByActorName: actor.name,
    createdAt: new Date().toISOString(),
    resolvedAt: null,
    resolvedByActorName: null,
  };
  await laundryDb.garmentIssues.add(issue);
  await recordOrderEvent(
    garment.orderId,
    "GarmentsUpdated",
    `${input.type} issue logged on ${garment.tagCode}: ${note}`,
  );
  return issue;
}

export async function resolveGarmentIssue(issueId: string): Promise<GarmentIssue> {
  const issue = await laundryDb.garmentIssues.get(issueId);
  if (!issue) throw new Error("This issue no longer exists.");
  if (issue.status === "Resolved") return issue;
  const actor = await resolveActor();
  const next: GarmentIssue = {
    ...issue,
    status: "Resolved",
    resolvedAt: new Date().toISOString(),
    resolvedByActorName: actor.name,
  };
  await laundryDb.garmentIssues.put(next);
  await recordOrderEvent(issue.orderId, "GarmentsUpdated", `Issue on garment resolved.`);
  return next;
}

export type TrackingResult = {
  orderId: string;
  orderNumber: string;
  status: string;
  customerName: string;
  dueAt: string | null;
  trackingToken: string;
  lines: { id: string; description: string; count: number; status: OrderLineStatus }[];
  garments: {
    id: string;
    tagCode: string;
    description: string;
    status: OrderLineStatus;
    color: string;
    size: string;
    issues: { type: string; note: string; status: string; visibleToCustomer: boolean }[];
  }[];
};

export async function lookupTracking(code: string): Promise<TrackingResult | null> {
  const trimmed = code.trim();
  if (trimmed === "") return null;
  const orders = await laundryDb.orders.toArray();
  const order = orders.find(
    (candidate) =>
      candidate.deletedAt === null &&
      (candidate.trackingToken === trimmed || candidate.id === trimmed || candidate.orderNumber === trimmed),
  );
  let resolvedOrder = order;
  if (!resolvedOrder) {
    const garment = await laundryDb.garments.where("tagCode").equals(trimmed).first();
    if (garment) {
      resolvedOrder = orders.find((candidate) => candidate.id === garment.orderId && candidate.deletedAt === null);
    }
  }
  if (!resolvedOrder) return null;
  const [lines, garments, issues, customer] = await Promise.all([
    laundryDb.orderLines.where("orderId").equals(resolvedOrder.id).toArray(),
    laundryDb.garments.where("orderId").equals(resolvedOrder.id).toArray(),
    laundryDb.garmentIssues.where("orderId").equals(resolvedOrder.id).toArray(),
    laundryDb.customers.get(resolvedOrder.customerId),
  ]);
  return {
    orderId: resolvedOrder.id,
    orderNumber: resolvedOrder.orderNumber,
    status: resolvedOrder.status,
    customerName: customer?.name ?? "Customer",
    dueAt: resolvedOrder.dueAt ?? null,
    trackingToken: resolvedOrder.trackingToken ?? resolvedOrder.id,
    lines: lines
      .filter((line) => line.deletedAt === null)
      .map((line) => ({
        id: line.id,
        description: line.description,
        count: line.count,
        status: line.status,
      })),
    garments: garments
      .filter((garment) => garment.deletedAt === null)
      .map((garment) => ({
        id: garment.id,
        tagCode: garment.tagCode,
        description: garment.description,
        status: garment.status,
        color: garment.color,
        size: garment.size,
        issues: issues
          .filter((issue) => issue.garmentId === garment.id && issue.visibleToCustomer)
          .map((issue) => ({
            type: issue.type,
            note: issue.note,
            status: issue.status,
            visibleToCustomer: issue.visibleToCustomer,
          })),
      })),
  };
}

export async function lookupScanCode(code: string): Promise<{ orderId: string; tagCode?: string } | null> {
  const trimmed = code.trim();
  if (trimmed === "") return null;
  const garment = await laundryDb.garments.where("tagCode").equals(trimmed).first();
  if (garment && garment.deletedAt === null) {
    return { orderId: garment.orderId, tagCode: garment.tagCode };
  }
  const order = await laundryDb.orders.where("orderNumber").equals(trimmed).first();
  if (order && order.deletedAt === null) return { orderId: order.id };
  const tracking = await lookupTracking(trimmed);
  if (tracking) return { orderId: tracking.orderId };
  return null;
}
