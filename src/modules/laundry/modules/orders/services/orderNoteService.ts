import { laundryDb } from "../../../db/database";
import type { OrderNote } from "../../../db/types";
import { ID_PREFIX, newId } from "../../../lib/ids";
import { recordOrderEvent } from "./orderEventService";

const MAX_NOTE_LENGTH = 2000;

function assertBody(body: string): string {
  const trimmed = body.trim();
  if (trimmed === "") throw new Error("Write a note before saving.");
  if (trimmed.length > MAX_NOTE_LENGTH) {
    throw new Error(`Notes are limited to ${MAX_NOTE_LENGTH} characters.`);
  }
  return trimmed;
}

export async function addOrderNote(orderId: string, body: string): Promise<OrderNote> {
  const text = assertBody(body);

  const note = await laundryDb.transaction(
    "rw",
    [laundryDb.orders, laundryDb.orderNotes],
    async () => {
      const order = await laundryDb.orders.get(orderId);
      if (!order || order.deletedAt !== null) {
        throw new Error("This order no longer exists.");
      }
      const now = new Date().toISOString();
      const next: OrderNote = {
        id: newId(ID_PREFIX.orderNote),
        orderId,
        body: text,
        createdAt: now,
        updatedAt: now,
      };
      await laundryDb.orderNotes.add(next);
      return next;
    },
  );

  await recordOrderEvent(orderId, "NoteAdded", "Order note added.");
  return note;
}

export async function updateOrderNote(noteId: string, body: string): Promise<OrderNote> {
  const text = assertBody(body);

  const note = await laundryDb.transaction("rw", laundryDb.orderNotes, async () => {
    const existing = await laundryDb.orderNotes.get(noteId);
    if (!existing) {
      throw new Error("This note no longer exists.");
    }
    const next: OrderNote = {
      ...existing,
      body: text,
      updatedAt: new Date().toISOString(),
    };
    await laundryDb.orderNotes.put(next);
    return next;
  });

  await recordOrderEvent(note.orderId, "NoteUpdated", "Order note updated.");
  return note;
}

export async function deleteOrderNote(noteId: string): Promise<void> {
  const note = await laundryDb.orderNotes.get(noteId);
  if (!note) {
    throw new Error("This note no longer exists.");
  }
  await laundryDb.orderNotes.delete(noteId);
  await recordOrderEvent(note.orderId, "NoteRemoved", "Order note removed.");
}
