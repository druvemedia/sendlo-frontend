/** Locale date-time for an ISO timestamp, or null when absent/unparseable (never "Invalid Date"). */
export function formatDateTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

const DAY_LABELS: Record<string, string> = {
  MONDAY: "Mon",
  TUESDAY: "Tue",
  WEDNESDAY: "Wed",
  THURSDAY: "Thu",
  FRIDAY: "Fri",
  SATURDAY: "Sat",
  SUNDAY: "Sun",
};

function formatTimeOfDay(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const t = value as Record<string, unknown>;
  const hours = typeof t.hours === "number" ? t.hours : 0;
  const minutes = typeof t.minutes === "number" ? t.minutes : 0;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/**
 * Best-effort one-line-per-period rendering of Google's raw `regularHours.periods` structure
 * (contract §6: passed through unflattened). Returns null when the shape isn't recognised — the
 * caller then shows an "unavailable" state rather than guessing at Google data.
 */
export function formatRegularHours(hours: Record<string, unknown> | null | undefined): string[] | null {
  if (!hours || !Array.isArray(hours.periods)) return null;
  const lines: string[] = [];
  for (const p of hours.periods as unknown[]) {
    if (!p || typeof p !== "object") continue;
    const period = p as Record<string, unknown>;
    const openDay = typeof period.openDay === "string" ? period.openDay : null;
    const open = formatTimeOfDay(period.openTime);
    const close = formatTimeOfDay(period.closeTime);
    if (!openDay || !open || !close) continue;
    lines.push(`${DAY_LABELS[openDay] ?? openDay} ${open}–${close}`);
  }
  return lines.length > 0 ? lines : null;
}
