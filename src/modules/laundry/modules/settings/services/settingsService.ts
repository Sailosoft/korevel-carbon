import { laundryDb } from "../../../db/database";
import type { AppSettings } from "../../../db/types";
import { assertPermission, resolveActor } from "../../auth/services/actor";
import { recordActivity } from "../../audit/services/activityService";
import { SETTINGS_ID, defaultSettings } from "../types";

export async function getSettings(): Promise<AppSettings> {
  const existing = await laundryDb.settings.get(SETTINGS_ID);
  if (existing) {
    return {
      ...defaultSettings(existing.updatedAt),
      ...existing,
      orderNumber: {
        ...defaultSettings(existing.updatedAt).orderNumber,
        ...existing.orderNumber,
      },
      loyalty: {
        ...defaultSettings(existing.updatedAt).loyalty,
        ...existing.loyalty,
      },
    };
  }
  const created = defaultSettings();
  await laundryDb.settings.put(created);
  return created;
}

export async function saveSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  await assertPermission("settings.manage");
  const current = await getSettings();
  const next: AppSettings = {
    ...current,
    ...patch,
    id: SETTINGS_ID,
    orderNumber: { ...current.orderNumber, ...(patch.orderNumber ?? {}) },
    loyalty: { ...current.loyalty, ...(patch.loyalty ?? {}) },
    updatedAt: new Date().toISOString(),
  };

  if (next.storeName.trim() === "") throw new Error("Store name is required.");
  if (!Number.isFinite(next.defaultTaxRate) || next.defaultTaxRate < 0 || next.defaultTaxRate > 100) {
    throw new Error("Default tax rate must be between 0 and 100.");
  }
  const prefix = next.orderNumber.prefix.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{1,12}$/.test(prefix)) {
    throw new Error("Order prefix must be 1–12 letters, numbers, dash or underscore.");
  }
  next.orderNumber.prefix = prefix;
  if (!Number.isInteger(next.orderNumber.padding) || next.orderNumber.padding < 3 || next.orderNumber.padding > 8) {
    throw new Error("Order sequence padding must be between 3 and 8.");
  }
  if (
    !Number.isFinite(next.loyalty.earnMinorPerPoint) ||
    next.loyalty.earnMinorPerPoint <= 0 ||
    !Number.isFinite(next.loyalty.pointValueMinor) ||
    next.loyalty.pointValueMinor <= 0
  ) {
    throw new Error("Loyalty values must be greater than zero.");
  }
  await laundryDb.settings.put(next);
  await recordActivity({
    module: "Settings",
    entityType: "settings",
    entityId: SETTINGS_ID,
    action: "Updated",
    summary: "Store settings updated.",
  });
  return next;
}

export { resolveActor };
