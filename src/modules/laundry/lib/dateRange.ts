export type DatePreset = "all" | "today" | "7d" | "30d" | "custom";

export type DateRangeValue = {
  preset: DatePreset;
  from: string | null;
  to: string | null;
};

export type ResolvedDateRange = {
  fromKey: string;
  toKey: string;
};

export const DATE_PRESET_OPTIONS: { value: DatePreset; label: string }[] = [
  { value: "all", label: "All time" },
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "custom", label: "Custom" },
];

export const DATE_PRESET_LABEL: Record<DatePreset, string> = {
  all: "All time",
  today: "Today",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  custom: "Custom",
};

export function createDateRange(): DateRangeValue {
  return { preset: "all", from: null, to: null };
}

export function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function resolveDateRange(
  value: DateRangeValue,
  now = new Date(),
): ResolvedDateRange | null {
  if (value.preset === "all") return null;

  const today = startOfDay(now);
  if (value.preset === "today") {
    const key = localDateKey(today);
    return { fromKey: key, toKey: key };
  }
  if (value.preset === "7d") {
    return { fromKey: localDateKey(addDays(today, -6)), toKey: localDateKey(today) };
  }
  if (value.preset === "30d") {
    return { fromKey: localDateKey(addDays(today, -29)), toKey: localDateKey(today) };
  }

  if (!value.from && !value.to) return null;
  const fromKey = value.from ?? "0000-01-01";
  const toKey = value.to ?? "9999-12-31";
  return fromKey <= toKey ? { fromKey, toKey } : { fromKey: toKey, toKey: fromKey };
}

export function isWithinDateRange(
  iso: string,
  range: ResolvedDateRange | null,
): boolean {
  if (!range) return true;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;
  const key = localDateKey(date);
  return key >= range.fromKey && key <= range.toKey;
}
