import { useLiveQuery } from "dexie-react-hooks";
import { laundryDb } from "../../../db/database";
import { useAuthStore } from "../../../stores/authStore";
import { defaultSettings, SETTINGS_ID } from "../types";

export function useSettings() {
  return useLiveQuery(async () => {
    const existing = await laundryDb.settings.get(SETTINGS_ID);
    const base = defaultSettings();
    return existing
      ? {
          ...base,
          ...existing,
          orderNumber: { ...base.orderNumber, ...existing.orderNumber },
          loyalty: { ...base.loyalty, ...existing.loyalty },
        }
      : base;
  }, []);
}

export function useCurrentUserId() {
  return useAuthStore((state) => state.currentUserId);
}
