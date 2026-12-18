export function formatDuration(ms: number): string {
  const abs = Math.abs(ms);
  const totalMinutes = Math.floor(abs / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  parts.push(`${minutes}m`);
  return parts.join(" ");
}

export function isLineOverdue(
  line: { status: string; dueAt?: string | null },
  now: Date = new Date(),
): boolean {
  if (!line.dueAt) return false;
  if (line.status === "Claimed" || line.status === "Cancelled") return false;
  return now.getTime() > new Date(line.dueAt).getTime();
}

export function timeRemainingLabel(dueAt: string | null | undefined, now: Date = new Date()): string | null {
  if (!dueAt) return null;
  const diff = new Date(dueAt).getTime() - now.getTime();
  return diff >= 0 ? `Due in ${formatDuration(diff)}` : `Overdue by ${formatDuration(diff)}`;
}

export function elapsedLabel(startedAt: string | null | undefined, now: Date = new Date()): string | null {
  if (!startedAt) return null;
  return `Elapsed ${formatDuration(now.getTime() - new Date(startedAt).getTime())}`;
}
