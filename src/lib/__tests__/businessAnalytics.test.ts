import { describe, expect, it } from "vitest";
import {
  changeLabel,
  changeTone,
  chartRows,
  formatMetric,
  noteText,
  periodLabel,
  rangeProblem,
  stateCopy,
  suggestGoogleLocation,
  trendSummary,
} from "@/lib/businessAnalytics";
import type { AnalyticsMetric } from "@/types/businessAnalytics";

const metric = (over: Partial<AnalyticsMetric> = {}): AnalyticsMetric => ({
  metric: "x",
  source: "google",
  unit: "count",
  state: "ok",
  current: 12,
  previous: 10,
  difference: 2,
  change_pct: 20,
  change_state: "up",
  period: { from: "2026-12-01", to: "2026-12-03", partial: false },
  compared: { from: "2026-11-28", to: "2026-11-30", partial: false },
  note: null,
  data_through: null,
  synced_at: null,
  trend: [],
  compared_trend: [],
  ...over,
});

describe("numbers", () => {
  it("shows a missing number as a dash and never as 0", () => {
    expect(formatMetric(null, "count")).toBe("—");
    expect(formatMetric(0, "count")).toBe("0");
  });
  it.each([
    [12345, "count", "12,345"],
    [66.7, "percent", "66.7%"],
    [4.32, "rating", "4.3"],
    [42, "minutes", "42 min"],
    [966, "minutes", "16 h 6 min"],
    [120, "minutes", "2 h"],
    [4320, "minutes", "3 days"],
  ] as const)("%s %s", (value, unit, text) => expect(formatMetric(value, unit)).toBe(text));
});

describe("changes", () => {
  it("uses percent for counts and points for rates", () => {
    expect(changeLabel(metric())).toBe("20%");
    expect(changeLabel(metric({ unit: "percent", difference: -3.2, change_pct: null, change_state: "down" }))).toBe("3.2 points");
    expect(changeLabel(metric({ unit: "rating", difference: 0.04, change_pct: null }))).toBe("0.04");
  });
  it("0 → 5 is new, 0 → 0 no change, and no history is said", () => {
    expect(changeLabel(metric({ change_state: "new", change_pct: null }))).toBe("New");
    expect(changeLabel(metric({ change_state: "no_change" }))).toBe("No change");
    expect(changeLabel(metric({ change_state: "not_enough_history", previous: null }))).toBe("Not enough history");
    expect(changeLabel(metric({ change_state: "unavailable", current: null }))).toBe("");
  });
  it("less is better for failures and waiting times", () => {
    expect(changeTone(metric())).toBe("good");
    expect(changeTone(metric(), true)).toBe("bad");
    expect(changeTone(metric({ change_state: "down" }), true)).toBe("good");
    expect(changeTone(metric({ change_state: "new" }))).toBe("neutral");
  });
});

describe("dates", () => {
  it("names the period, with both years when it spans two", () => {
    expect(periodLabel({ from: "2026-12-01", to: "2026-12-18", partial: true })).toBe("1 Dec – 18 Dec 2026");
    expect(periodLabel({ from: "2025-12-20", to: "2026-01-05", partial: false })).toBe("20 Dec 2025 – 5 Jan 2026");
    expect(periodLabel({ from: "2026-12-18", to: "2026-12-18", partial: false })).toBe("18 Dec 2026");
  });
  it("says that today's Instagram figures come tomorrow", () => {
    const note = { note: "latest_available_day", period: { from: "2026-12-20", to: "2026-12-20", partial: true } };
    expect(noteText({ ...note, source: "instagram" })).toBe("Today is available tomorrow. Showing 20 Dec.");
    expect(noteText({ ...note, source: "google" })).toBe("The latest day Google has reported is 20 Dec.");
    expect(noteText({ note: null, period: null, source: "google" })).toBeNull();
  });
  it("checks a custom range before anything is asked for", () => {
    const today = "2026-12-21";
    const custom = (dateFrom?: string, dateTo?: string) => rangeProblem({ period: "custom", dateFrom, dateTo }, today);
    expect(rangeProblem({ period: "today" }, today)).toBeNull();
    expect(custom("2026-12-01")).toMatch(/start and an end/);
    expect(custom("2026-12-05", "2026-12-01")).toMatch(/before the end/);
    expect(custom("2026-12-05", "2026-12-22")).toMatch(/future/);
    expect(custom("2025-12-20", "2026-12-21")).toMatch(/366/);
    expect(custom("2025-12-21", "2026-12-21")).toBeNull();
  });
});

describe("states", () => {
  it("gives every reason its own words", () => {
    const titles = (["not_connected", "reconnect_required", "not_synced_yet", "not_reported", "unavailable"] as const).map(
      (s) => stateCopy(s, "google").title,
    );
    expect(new Set(titles).size).toBe(5);
  });
});

describe("charts", () => {
  it("keeps an unknown day as a gap", () => {
    expect(chartRows([{ date: "2026-12-01", value: null }], [])).toEqual([
      { date: "2026-12-01", current: null, comparedDate: null, compared: null },
    ]);
  });
  it("says in words what the line shows, gaps included", () => {
    const trend = [
      { date: "2026-12-01", value: 3 },
      { date: "2026-12-02", value: 9 },
      { date: "2026-12-03", value: null },
    ];
    expect(trendSummary("Calls", metric({ trend }))).toBe(
      "Calls: 12 from 1 Dec – 3 Dec 2026, up 20% from 10, highest on 2 Dec with 9, 1 day has no data.",
    );
    expect(trendSummary("Calls", metric({ trend: [] }))).toBe("Calls: no daily figures for these dates.");
  });
});

describe("suggesting a Google location", () => {
  const google = [
    { id: "a", name: "Skyline Dental Vashi" },
    { id: "b", name: "Skyline Dental Thane" },
    { id: "c", name: null },
  ];
  const suggest = (location_name: string, business_name = "Skyline Dental") =>
    suggestGoogleLocation({ location_name, business_name }, google)?.id ?? null;
  it("finds the one that matches", () => {
    expect(suggest("Vashi")).toBe("a");
    expect(suggest("Skyline Dental, Thane", "SD")).toBe("b");
  });
  it("stays silent when it isn't clear", () => {
    expect(suggest("Skyline Dental", "")).toBeNull();
    expect(suggest("Pop-up camp", "Bright Smiles")).toBeNull();
    expect(suggest("", "")).toBeNull();
  });
});
