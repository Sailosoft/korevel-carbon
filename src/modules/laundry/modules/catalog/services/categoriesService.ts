import { laundryDb } from "../../../db/database";
import type { Category } from "../../../db/types";
import { ID_PREFIX, newId } from "../../../lib/ids";
import { requiredText } from "../../../lib/validation";
import { assertPermission } from "../../auth/services/actor";

export type CategoryInput = {
  id?: string;
  name: string;
  kind: Category["kind"];
  description: string;
  sortOrder: number;
  isActive: boolean;
};

export async function saveCategory(input: CategoryInput): Promise<Category> {
  await assertPermission("catalog.manage");
  const name = requiredText(input.name, "Category name");
  const nameKey = name.toUpperCase();
  const all = await laundryDb.categories.toArray();
  if (all.some((category) => category.nameKey === nameKey && category.id !== input.id)) {
    throw new Error("A category with this name already exists.");
  }
  const now = new Date().toISOString();
  if (input.id) {
    const existing = await laundryDb.categories.get(input.id);
    if (!existing || existing.deletedAt !== null) throw new Error("This category no longer exists.");
    const next: Category = {
      ...existing,
      name,
      nameKey,
      kind: input.kind,
      description: input.description.trim(),
      sortOrder: Number.isFinite(input.sortOrder) ? input.sortOrder : existing.sortOrder,
      isActive: input.isActive,
      updatedAt: now,
    };
    await laundryDb.categories.put(next);
    return next;
  }
  const created: Category = {
    id: newId(ID_PREFIX.category),
    name,
    nameKey,
    kind: input.kind,
    description: input.description.trim(),
    sortOrder: Number.isFinite(input.sortOrder) ? input.sortOrder : all.length,
    isActive: input.isActive,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await laundryDb.categories.add(created);
  return created;
}

export async function archiveCategory(id: string): Promise<void> {
  await assertPermission("catalog.manage");
  const category = await laundryDb.categories.get(id);
  if (!category || category.deletedAt !== null) throw new Error("This category no longer exists.");
  const now = new Date().toISOString();
  await laundryDb.categories.put({
    ...category,
    isActive: false,
    nameKey: `DELETED-${category.id}-${category.nameKey ?? category.name}`,
    deletedAt: now,
    updatedAt: now,
  });
}
