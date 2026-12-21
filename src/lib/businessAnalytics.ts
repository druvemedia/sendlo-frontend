import { differenceInCalendarDays, format, parseISO } from "date-fns";
import type {
  AnalyticsMetric,
  AnalyticsRange,
  AnalyticsTrendPoint,
  BusinessPeriod,
  MetricSource,
  MetricState,
  MetricUnit,
  PeriodOut,
} from "@/types/businessAnalytics";

/** Display rules of the Analytics screens as pure functions, so that every card says the same thing the same way. */

export const PERIOD_LABELS: Record<BusinessPeriod, string> = {
  today: "Today",
  yesterday: "Yesterday",
  last_7_days: "Last 7 days",
  last_30_days: "Last 30 days",
  this_month: "This month",
  last_month: "Last month",
  custom: "Custom dates",
};

export const SOURCE_LABELS: Record<MetricSource, string> = {
  google: "Google",
  sendlo: "Sendlo",
  instagram: "Instagram",
};

export const MAX_RANGE_DAYS = 366;

/** Why a custom range can't be asked for yet, or null. */
export function rangeProblem(range: Pick<AnalyticsRange, "period" | "dateFrom" | "dateTo">, today: string): string | null {
  if (range.period !== "custom") return null;
  if (!range.dateFrom || !range.dateTo) return "Pick a start and an end date.";
  if (range.dateFrom > range.dateTo) return "The start date must be before the end date.";
  if (range.dateTo > today) return "The end date can't be in the future.";
  if (differenceInCalendarDays(parseISO(range.dateTo), parseISO(range.dateFrom)) + 1 > MAX_RANGE_DAYS)
    return `Choose at most ${MAX_RANGE_DAYS} days.`;
  return null;
}

const NUMBER = new Intl.NumberFormat("en-US");

function minutes(value: number): string {
  const total = Math.round(value);
  if (total < 60) return `${total} min`;
  if (total < 48 * 60) {
    const rest = total % 60;
    return rest ? `${Math.floor(total / 60)} h ${rest} min` : `${total / 60} h`;
  }
  return `${NUMBER.format(Math.round(total / 144) / 10)} days`;
}

export function formatMetric(value: number | null, unit: MetricUnit): string {
  if (value === null) return "—";
  if (unit === "percent") return `${NUMBER.format(Math.round(value * 10) / 10)}%`;
  if (unit === "rating") return value.toFixed(1);
  if (unit === "minutes") return minutes(value);
  return NUMBER.format(value);
}

export function shortDate(iso: string): string {
  return format(parseISO(iso), "d MMM");
}

export function periodLabel(period: PeriodOut): string {
  const from = parseISO(period.from);
  const to = parseISO(period.to);
  if (period.from === period.to) return format(from, "d MMM yyyy");
  return `${format(from, from.getFullYear() === to.getFullYear() ? "d MMM" : "d MMM yyyy")} – ${format(to, "d MMM yyyy")}`;
}

/** The change in words; colour and arrow only repeat it. */
export function changeLabel(metric: AnalyticsMetric): string {
  switch (metric.change_state) {
    case "new":
      return "New";
    case "no_change":
      return "No change";
    case "not_enough_history":
      return "Not enough history";
    case "unavailable":
      return "";
    default: {
      const size = Math.abs(metric.difference ?? 0);
      if (metric.unit === "count") return `${NUMBER.format(Math.abs(metric.change_pct ?? 0))}%`;
      if (metric.unit === "percent") return `${NUMBER.format(size)} points`;
      if (metric.unit === "rating") return size.toFixed(size < 0.1 ? 2 : 1);
      return minutes(size);
    }
  }
}

/** Whether a change is welcome. For failures and response times less is better. */
export function changeTone(metric: AnalyticsMetric, lowerIsBetter = false): "good" | "bad" | "neutral" {
  if (metric.change_state !== "up" && metric.change_state !== "down") return "neutral";
  return (metric.change_state === "up") !== lowerIsBetter ? "good" : "bad";
}

export interface StateCopy {
  title: string;
  detail: string;
}

/** Why there is no number. */
export function stateCopy(state: MetricState, source: MetricSource): StateCopy {
  switch (state) {
    case "not_connected":
      return source === "sendlo"
        ? { title: "Nothing here yet", detail: "This starts once you use it in Sendlo." }
        : { title: "Not connected", detail: `Connect ${SOURCE_LABELS[source]} to see this.` };
    case "reconnect_required":
      return { title: "Reconnect needed", detail: "Sendlo no longer has access to this Google account." };
    case "not_synced_yet":
      return { title: "First sync pending", detail: `${SOURCE_LABELS[source]} figures appear after the first sync.` };
    case "not_reported":
      return { title: "Not reported", detail: `${SOURCE_LABELS[source]} doesn't report this for your business.` };
    default:
      return { title: "Not available", detail: "There is no data for these dates." };
  }
}

/** How the dates were chosen, when they aren't simply what was asked for. */
export function noteText(metric: Pick<AnalyticsMetric, "note" | "period" | "source">): string | null {
  const through = metric.period ? shortDate(metric.period.to) : null;
  switch (metric.note) {
    case "same_time_yesterday":
      return "Compared with yesterday up to the same time.";
    case "latest_available_day":
      return metric.source === "instagram"
        ? `Today is available tomorrow. Showing ${through}.`
        : `The latest day ${SOURCE_LABELS[metric.source]} has reported is ${through}.`;
    case "month_to_date":
      return "Compared with the same days of the month before.";
    case "shorter_previous_month":
      return "The month before is shorter and is compared in full.";
    case "data_delay":
      return `Data through ${through}; both periods stop there.`;
    default:
      return null;
  }
}

/** The chart in one sentence, for everyone who can't or doesn't want to read the line. */
export function trendSummary(label: string, metric: AnalyticsMetric): string {
  const known = metric.trend.filter((p): p is { date: string; value: number } => p.value !== null);
  if (known.length === 0) return `${label}: no daily figures for these dates.`;
  const best = known.reduce((a, b) => (b.value > a.value ? b : a));
  const gaps = metric.trend.length - known.length;
  const parts = [`${label}: ${formatMetric(metric.current, metric.unit)}${metric.period ? ` from ${periodLabel(metric.period)}` : ""}`];
  if (metric.change_state === "up" || metric.change_state === "down")
    parts.push(`${metric.change_state} ${changeLabel(metric)} from ${formatMetric(metric.previous, metric.unit)}`);
  if (best.value > 0) parts.push(`highest on ${shortDate(best.date)} with ${formatMetric(best.value, metric.unit)}`);
  if (gaps) parts.push(`${gaps} ${gaps === 1 ? "day has" : "days have"} no data`);
  return `${parts.join(", ")}.`;
}

export interface ChartRow {
  date: string;
  current: number | null;
  comparedDate: string | null;
  compared: number | null;
}

/** Both periods on one axis, first day on first day. */
export function chartRows(trend: AnalyticsTrendPoint[], compared: AnalyticsTrendPoint[]): ChartRow[] {
  return trend.map((point, i) => ({
    date: point.date,
    current: point.value,
    comparedDate: compared[i]?.date ?? null,
    compared: compared[i]?.value ?? null,
  }));
}

const words = (text: string | null | undefined) =>
  (text ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);

/**
 * The Google location a Sendlo location probably is, or null. Only offered, never saved without a click: it needs a
 * clear winner whose name contains every word of the Sendlo name (or the other way round).
 */
export function suggestGoogleLocation<T extends { id: string; name: string | null }>(
  sendlo: { location_name: string; business_name: string },
  candidates: T[],
): T | null {
  const own = [words(sendlo.location_name), words(`${sendlo.business_name} ${sendlo.location_name}`)];
  const scored = candidates
    .map((candidate) => {
      const theirs = words(candidate.name);
      const score = Math.max(
        ...own.map((mine) => {
          if (!mine.length || !theirs.length) return 0;
          const shared = mine.filter((w) => theirs.includes(w)).length;
          return shared === mine.length || shared === theirs.length ? shared / Math.max(mine.length, theirs.length) : 0;
        }),
      );
      return { candidate, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);
  if (!scored.length || (scored.length > 1 && scored[0].score === scored[1].score)) return null;
  return scored[0].candidate;
}
