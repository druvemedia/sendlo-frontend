import { logoStatusCopy } from "@/lib/gmbLogo";
import { describe, expect, it } from "vitest";
import {
  buildCreateInput,
  buildUpdateInput,
  canCancelSeries,
  canEditSeries,
  canPauseSeries,
  canResumeSeries,
  canSkipOccurrence,
  detectEndConditionMode,
  detectRecurrenceMode,
  endConditionSummary,
  occurrenceStatusLabel,
  pausedReasonLabel,
  recurrenceSummary,
  seriesFormSchema,
  seriesStatusLabel,
  seriesToFormValues,
  type SeriesFormValues,
  occurrenceFailureText,
} from "@/lib/gmbPostSeries";
import { makeSeries } from "@/test/gmb-test-utils";
import type { GmbPostSeriesOccurrenceStatus, GmbPostSeriesPausedReason, GmbPostSeriesStatus } from "@/types/gmb";

const baseValues: SeriesFormValues = {
  mode: "DAILY",
  custom_unit: "DAY",
  custom_interval: "1",
  weekdays: [],
  local_time: "09:00",
  time_zone: "Asia/Kolkata",
  start_date: "2026-10-01",
  end_mode: "NEVER",
  end_date: "",
  max_occurrences: "",
  topic_mode: "AUTO",
  topic: "",
  details: "",
  cta_text: "",
  cta_action_type: "NONE",
  cta_url: "",
  approval_mode: "MANUAL",
};

describe("detectRecurrenceMode — only the four supported shapes are ever produced", () => {
  it("DAY/1 -> DAILY", () => expect(detectRecurrenceMode("DAY", 1)).toBe("DAILY"));
  it("DAY/2 -> ALTERNATE", () => expect(detectRecurrenceMode("DAY", 2)).toBe("ALTERNATE"));
  it("WEEK/1 -> WEEKLY", () => expect(detectRecurrenceMode("WEEK", 1)).toBe("WEEKLY"));
  it("DAY/5 -> CUSTOM", () => expect(detectRecurrenceMode("DAY", 5)).toBe("CUSTOM"));
  it("WEEK/3 -> CUSTOM", () => expect(detectRecurrenceMode("WEEK", 3)).toBe("CUSTOM"));
});

describe("detectEndConditionMode", () => {
  it("end_date set -> END_DATE", () => expect(detectEndConditionMode("2026-12-01", null)).toBe("END_DATE"));
  it("max_occurrences set -> MAX_OCCURRENCES", () => expect(detectEndConditionMode(null, 10)).toBe("MAX_OCCURRENCES"));
  it("neither -> NEVER", () => expect(detectEndConditionMode(null, null)).toBe("NEVER"));
});

describe("seriesFormSchema — only the four backend-supported recurrence shapes validate", () => {
  it("DAILY is valid with no weekdays", () => {
    expect(seriesFormSchema.safeParse({ ...baseValues, mode: "DAILY" }).success).toBe(true);
  });
  it("ALTERNATE is valid with no weekdays", () => {
    expect(seriesFormSchema.safeParse({ ...baseValues, mode: "ALTERNATE" }).success).toBe(true);
  });
  it("WEEKLY requires at least one weekday", () => {
    expect(seriesFormSchema.safeParse({ ...baseValues, mode: "WEEKLY", weekdays: [] }).success).toBe(false);
    expect(seriesFormSchema.safeParse({ ...baseValues, mode: "WEEKLY", weekdays: ["MON"] }).success).toBe(true);
  });
  it("CUSTOM DAY: interval must be 1-30", () => {
    expect(seriesFormSchema.safeParse({ ...baseValues, mode: "CUSTOM", custom_unit: "DAY", custom_interval: "30" }).success).toBe(true);
    expect(seriesFormSchema.safeParse({ ...baseValues, mode: "CUSTOM", custom_unit: "DAY", custom_interval: "31" }).success).toBe(false);
    expect(seriesFormSchema.safeParse({ ...baseValues, mode: "CUSTOM", custom_unit: "DAY", custom_interval: "0" }).success).toBe(false);
  });
  it("CUSTOM WEEK: interval must be 1-4, weekdays required", () => {
    expect(seriesFormSchema.safeParse({ ...baseValues, mode: "CUSTOM", custom_unit: "WEEK", custom_interval: "4", weekdays: ["MON"] }).success).toBe(true);
    expect(seriesFormSchema.safeParse({ ...baseValues, mode: "CUSTOM", custom_unit: "WEEK", custom_interval: "5", weekdays: ["MON"] }).success).toBe(false);
    expect(seriesFormSchema.safeParse({ ...baseValues, mode: "CUSTOM", custom_unit: "WEEK", custom_interval: "2", weekdays: [] }).success).toBe(false);
  });

  it("end_mode END_DATE requires a date not before start_date", () => {
    expect(seriesFormSchema.safeParse({ ...baseValues, end_mode: "END_DATE", end_date: "" }).success).toBe(false);
    expect(seriesFormSchema.safeParse({ ...baseValues, end_mode: "END_DATE", end_date: "2026-09-01" }).success).toBe(false);
    expect(seriesFormSchema.safeParse({ ...baseValues, end_mode: "END_DATE", end_date: "2026-12-01" }).success).toBe(true);
  });
  it("end_mode MAX_OCCURRENCES requires 1-366", () => {
    expect(seriesFormSchema.safeParse({ ...baseValues, end_mode: "MAX_OCCURRENCES", max_occurrences: "366" }).success).toBe(true);
    expect(seriesFormSchema.safeParse({ ...baseValues, end_mode: "MAX_OCCURRENCES", max_occurrences: "367" }).success).toBe(false);
    expect(seriesFormSchema.safeParse({ ...baseValues, end_mode: "MAX_OCCURRENCES", max_occurrences: "0" }).success).toBe(false);
  });

  it("MANUAL topic mode requires a non-empty topic", () => {
    expect(seriesFormSchema.safeParse({ ...baseValues, topic_mode: "MANUAL", topic: "" }).success).toBe(false);
    expect(seriesFormSchema.safeParse({ ...baseValues, topic_mode: "MANUAL", topic: "Weekly specials" }).success).toBe(true);
  });

  it("a CTA type requiring a URL rejects an empty one", () => {
    expect(seriesFormSchema.safeParse({ ...baseValues, cta_action_type: "BOOK", cta_url: "" }).success).toBe(false);
    expect(seriesFormSchema.safeParse({ ...baseValues, cta_action_type: "BOOK", cta_url: "https://example.com" }).success).toBe(true);
  });
  it("CALL never requires a URL", () => {
    expect(seriesFormSchema.safeParse({ ...baseValues, cta_action_type: "CALL", cta_url: "" }).success).toBe(true);
  });
});

describe("buildCreateInput — exact backend contract fields only, for every supported mode", () => {
  it("DAILY resolves to DAY/interval 1/no weekdays", () => {
    const input = buildCreateInput({ ...baseValues, mode: "DAILY" });
    expect(input.frequency_unit).toBe("DAY");
    expect(input.interval).toBe(1);
    expect(input.weekdays).toEqual([]);
  });
  it("ALTERNATE resolves to DAY/interval 2/no weekdays", () => {
    const input = buildCreateInput({ ...baseValues, mode: "ALTERNATE" });
    expect(input.frequency_unit).toBe("DAY");
    expect(input.interval).toBe(2);
    expect(input.weekdays).toEqual([]);
  });
  it("WEEKLY resolves to WEEK/interval 1/the selected weekdays", () => {
    const input = buildCreateInput({ ...baseValues, mode: "WEEKLY", weekdays: ["MON", "WED", "FRI"] });
    expect(input.frequency_unit).toBe("WEEK");
    expect(input.interval).toBe(1);
    expect(input.weekdays).toEqual(["MON", "WED", "FRI"]);
  });
  it("CUSTOM DAY resolves to the chosen unit/interval, no weekdays even if some are set", () => {
    const input = buildCreateInput({ ...baseValues, mode: "CUSTOM", custom_unit: "DAY", custom_interval: "7", weekdays: ["MON"] });
    expect(input.frequency_unit).toBe("DAY");
    expect(input.interval).toBe(7);
    expect(input.weekdays).toEqual([]);
  });
  it("CUSTOM WEEK resolves to WEEK/the chosen interval/the selected weekdays", () => {
    const input = buildCreateInput({ ...baseValues, mode: "CUSTOM", custom_unit: "WEEK", custom_interval: "3", weekdays: ["TUE", "THU"] });
    expect(input.frequency_unit).toBe("WEEK");
    expect(input.interval).toBe(3);
    expect(input.weekdays).toEqual(["TUE", "THU"]);
  });

  it("never sends both end_date and max_occurrences", () => {
    const endDate = buildCreateInput({ ...baseValues, end_mode: "END_DATE", end_date: "2026-12-01" });
    expect(endDate.end_date).toBe("2026-12-01");
    expect(endDate.max_occurrences).toBeNull();
    const count = buildCreateInput({ ...baseValues, end_mode: "MAX_OCCURRENCES", max_occurrences: "10" });
    expect(count.end_date).toBeNull();
    expect(count.max_occurrences).toBe(10);
    const never = buildCreateInput({ ...baseValues, end_mode: "NEVER" });
    expect(never.end_date).toBeNull();
    expect(never.max_occurrences).toBeNull();
  });

  it("serializes exactly the fields the backend's GmbPostSeriesCreateInput expects, nothing invented", () => {
    const input = buildCreateInput({ ...baseValues, topic_mode: "MANUAL", topic: " Autumn menu ", details: " fresh ", cta_text: " Order ", cta_action_type: "ORDER", cta_url: "https://x.test" });
    expect(Object.keys(input).sort()).toEqual(["end_date", "frequency_unit", "interval", "local_time", "max_occurrences", "start_date", "template", "time_zone", "weekdays"].sort());
    expect(input.template).toEqual({
      topic_mode: "MANUAL",
      topic: "Autumn menu",
      details: "fresh",
      cta_text: "Order",
      cta_action_type: "ORDER",
      cta_url: "https://x.test",
    });
  });

  it("AUTO topic mode never sends a topic even if the field has stale text", () => {
    const input = buildCreateInput({ ...baseValues, topic_mode: "AUTO", topic: "leftover text" });
    expect(input.template?.topic).toBeNull();
  });

  it("a CTA type that forbids a URL (CALL) never sends one", () => {
    const input = buildCreateInput({ ...baseValues, cta_action_type: "CALL", cta_url: "https://stale.example" });
    expect(input.template?.cta_url).toBeNull();
  });
});

describe("buildUpdateInput — only what actually changed, plus version; start_date is never sent", () => {
  it("no changes: only version", () => {
    const original = makeSeries({ frequency_unit: "DAY", interval: 1, weekdays: [], local_time: "09:00", time_zone: "Asia/Kolkata", end_date: null, max_occurrences: null, version: 4 });
    const values = seriesToFormValues(original, null);
    const changes = buildUpdateInput(values, original);
    expect(changes).toEqual({ version: 4 });
  });

  it("changing only the time sends only local_time + version", () => {
    const original = makeSeries({ local_time: "09:00", version: 2 });
    const values = { ...seriesToFormValues(original, null), local_time: "14:00" };
    const changes = buildUpdateInput(values, original);
    expect(changes).toEqual({ version: 2, local_time: "14:00" });
  });

  it("start_date is NEVER included, even though it's part of the form model", () => {
    const original = makeSeries({ start_date: "2026-09-20", version: 1 });
    const values = { ...seriesToFormValues(original, null), local_time: "10:00" };
    const changes = buildUpdateInput(values, original);
    expect(changes).not.toHaveProperty("start_date");
  });

  it("switching end-condition mode sends BOTH fields explicitly (the backend accepts this exactly like its own auto-clear)", () => {
    const original = makeSeries({ end_date: null, max_occurrences: 10, version: 1 });
    const values: SeriesFormValues = { ...seriesToFormValues(original, null), end_mode: "END_DATE", end_date: "2026-12-25" };
    const changes = buildUpdateInput(values, original);
    expect(changes.end_date).toBe("2026-12-25");
    expect(changes.max_occurrences).toBeNull();
  });

  it("template changes are sent as a partial patch, only the changed keys", () => {
    const original = makeSeries({ version: 1, template: { topic_mode: "AUTO", topic: null, details: "old details", cta_text: null, cta_action_type: null, cta_url: null } });
    const values = { ...seriesToFormValues(original, null), details: "new details" };
    const changes = buildUpdateInput(values, original);
    expect(changes.template).toEqual({ details: "new details" });
  });

  it("a genuinely unchanged template sends no template key at all", () => {
    const original = makeSeries({ version: 1, template: { topic_mode: "AUTO", topic: null, details: "same", cta_text: null, cta_action_type: null, cta_url: null } });
    const values = seriesToFormValues(original, null);
    const changes = buildUpdateInput(values, original);
    expect(changes).not.toHaveProperty("template");
  });
});

describe("seriesToFormValues", () => {
  it("edit mode reads every field back from the real series, including start_date", () => {
    const series = makeSeries({
      frequency_unit: "WEEK",
      interval: 1,
      weekdays: ["MON", "FRI"],
      local_time: "08:30",
      time_zone: "Europe/London",
      start_date: "2026-09-01",
      end_date: "2026-12-01",
      max_occurrences: null,
      template: { topic_mode: "MANUAL", topic: "Weekly special", details: "d", cta_text: "c", cta_action_type: "BOOK", cta_url: "https://x.test" },
    });
    expect(seriesToFormValues(series, null)).toEqual({
      mode: "WEEKLY",
      custom_unit: "WEEK",
      custom_interval: "1",
      weekdays: ["MON", "FRI"],
      local_time: "08:30",
      time_zone: "Europe/London",
      start_date: "2026-09-01",
      end_mode: "END_DATE",
      end_date: "2026-12-01",
      max_occurrences: "",
      topic_mode: "MANUAL",
      topic: "Weekly special",
      details: "d",
      cta_text: "c",
      cta_action_type: "BOOK",
      cta_url: "https://x.test",
      approval_mode: "MANUAL", // GMB-12H-2: an older series response without the field reads as MANUAL
    });
  });

  it("create mode defaults to Daily, no end condition, automatic topics, and the given context timezone", () => {
    const values = seriesToFormValues(null, "America/New_York");
    expect(values.mode).toBe("DAILY");
    expect(values.end_mode).toBe("NEVER");
    expect(values.topic_mode).toBe("AUTO");
    expect(values.time_zone).toBe("America/New_York");
    expect(values.start_date).toBe("");
  });

  it("create mode with no context timezone leaves it empty — never inferred another way", () => {
    expect(seriesToFormValues(null, null).time_zone).toBe("");
  });
});

describe("eligibility helpers — backend state is the sole authority, no second state machine", () => {
  it("canEditSeries/canPauseSeries: only ACTIVE", () => {
    expect(canEditSeries({ status: "ACTIVE" })).toBe(true);
    expect(canPauseSeries({ status: "ACTIVE" })).toBe(true);
    for (const status of ["PAUSED", "COMPLETED", "CANCELLED"] as GmbPostSeriesStatus[]) {
      expect(canEditSeries({ status })).toBe(false);
      expect(canPauseSeries({ status })).toBe(false);
    }
  });
  it("canResumeSeries: only PAUSED", () => {
    expect(canResumeSeries({ status: "PAUSED" })).toBe(true);
    for (const status of ["ACTIVE", "COMPLETED", "CANCELLED"] as GmbPostSeriesStatus[]) {
      expect(canResumeSeries({ status })).toBe(false);
    }
  });
  it("canCancelSeries: everything except COMPLETED", () => {
    expect(canCancelSeries({ status: "COMPLETED" })).toBe(false);
    for (const status of ["ACTIVE", "PAUSED", "CANCELLED"] as GmbPostSeriesStatus[]) {
      expect(canCancelSeries({ status })).toBe(true);
    }
  });
  it("canSkipOccurrence: only the still-open statuses", () => {
    for (const status of ["PENDING_GENERATION", "GENERATING", "AWAITING_APPROVAL", "SCHEDULED"] as GmbPostSeriesOccurrenceStatus[]) {
      expect(canSkipOccurrence(status)).toBe(true);
    }
    for (const status of ["PUBLISHING", "PUBLISHED", "FAILED", "UNKNOWN", "GENERATION_FAILED", "EXPIRED", "SKIPPED", "CANCELLED", "MISSED"] as GmbPostSeriesOccurrenceStatus[]) {
      expect(canSkipOccurrence(status)).toBe(false);
    }
  });
});

describe("status labels — three SEPARATE maps, every exact backend value handled, no fallthrough", () => {
  it.each(["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"] as GmbPostSeriesStatus[])("seriesStatusLabel(%s) is a real label", (s) => {
    expect(seriesStatusLabel(s)).not.toBe(s);
  });
  it.each(["OWNER", "LOCATION_CONTENT_EXPIRED", "LOCATION_DISABLED", "ACCOUNT_DISCONNECTED", "CONSECUTIVE_FAILURES", "NO_APPROVALS"] as GmbPostSeriesPausedReason[])(
    "pausedReasonLabel(%s) is a real, non-raw label",
    (r) => {
      expect(pausedReasonLabel(r)).not.toBe(r);
    },
  );
  it("pausedReasonLabel(null) is null — never shown for a non-paused series", () => {
    expect(pausedReasonLabel(null)).toBeNull();
  });
  it.each([
    "PENDING_GENERATION", "GENERATING", "AWAITING_APPROVAL", "SCHEDULED", "PUBLISHING", "PUBLISHED",
    "FAILED", "UNKNOWN", "GENERATION_FAILED", "EXPIRED", "SKIPPED", "CANCELLED", "MISSED",
  ] as GmbPostSeriesOccurrenceStatus[])("occurrenceStatusLabel(%s) is a real label", (s) => {
    expect(occurrenceStatusLabel(s)).not.toBe(s);
  });
});

describe("recurrenceSummary / endConditionSummary — presentation only, never predicts a future date", () => {
  it("daily", () => expect(recurrenceSummary({ frequency_unit: "DAY", interval: 1, weekdays: [], local_time: "09:00" })).toBe("Every day at 09:00"));
  it("alternate", () => expect(recurrenceSummary({ frequency_unit: "DAY", interval: 2, weekdays: [], local_time: "09:00" })).toBe("Every other day at 09:00"));
  it("custom day", () => expect(recurrenceSummary({ frequency_unit: "DAY", interval: 5, weekdays: [], local_time: "09:00" })).toBe("Every 5 days at 09:00"));
  it("weekly", () => expect(recurrenceSummary({ frequency_unit: "WEEK", interval: 1, weekdays: ["MON", "WED"], local_time: "14:00" })).toBe("Weekly on Mon, Wed at 14:00"));
  it("custom week", () => expect(recurrenceSummary({ frequency_unit: "WEEK", interval: 2, weekdays: ["FRI"], local_time: "09:00" })).toBe("Every 2 weeks on Fri at 09:00"));

  it("never / end date / max occurrences", () => {
    expect(endConditionSummary({ end_date: null, max_occurrences: null })).toBe("No end date");
    expect(endConditionSummary({ end_date: "2026-12-01", max_occurrences: null })).toBe("Ends 2026-12-01");
    expect(endConditionSummary({ end_date: null, max_occurrences: 10 })).toBe("Ends after 10 posts");
    expect(endConditionSummary({ end_date: null, max_occurrences: 1 })).toBe("Ends after 1 post");
  });
});

describe("occurrenceFailureText (GMB-11F)", () => {
  it("maps NO_TOPIC_AVAILABLE to plain, actionable guidance", () => {
    const text = occurrenceFailureText({ generation_block_reason: "NO_TOPIC_AVAILABLE", failure_message: "x (ValidationException)" });
    expect(text).toMatch(/^Generation blocked: no topic is available for this Auto series\./);
    expect(text).not.toMatch(/ValidationException/);
  });

  it("falls back to failure_message for unknown codes and for no code", () => {
    expect(occurrenceFailureText({ generation_block_reason: "FUTURE_CODE", failure_message: "Backend text" })).toBe("Backend text");
    expect(occurrenceFailureText({ generation_block_reason: null, failure_message: "Backend text" })).toBe("Backend text");
    expect(occurrenceFailureText({ failure_message: "Backend text" })).toBe("Backend text");
  });

  it("returns null when there is nothing to explain", () => {
    expect(occurrenceFailureText({ generation_block_reason: null, failure_message: null })).toBeNull();
    expect(occurrenceFailureText({ failure_message: "" })).toBeNull();
  });
});

describe("occurrenceFailureText — GMB-12G-4 TOPIC_UNRELATED", () => {
  it("translates the structured reason to plain language, never the enum", () => {
    const text = occurrenceFailureText({ generation_block_reason: "TOPIC_UNRELATED", failure_message: "Draft generation failed (GenerationBlockedError)" });
    expect(text).toMatch(/doesn't appear to relate to this business/);
    expect(text).not.toContain("TOPIC_UNRELATED");
    expect(text).not.toMatch(/GenerationBlockedError/);
  });

  it("NO_TOPIC_AVAILABLE keeps its existing copy and other failures keep the backend message", () => {
    expect(occurrenceFailureText({ generation_block_reason: "NO_TOPIC_AVAILABLE", failure_message: "x" })).toMatch(
      /no topic is available for this Auto series/,
    );
    expect(occurrenceFailureText({ generation_block_reason: null, failure_message: "Draft generation failed (ProviderError)" })).toBe(
      "Draft generation failed (ProviderError)",
    );
  });
});

describe("logoStatusCopy — GMB-12G-4", () => {
  it.each([
    ["TRANSPARENT_ORIGINAL", "Transparent logo ready for posts.", "ok"],
    ["BACKGROUND_REMOVED", "Background removed automatically.", "ok"],
    ["BACKGROUND_KEPT", "Background kept — upload a transparent PNG for best results.", "info"],
    ["FAILED", "Logo processing needs attention. Posts can still be generated without the logo.", "warning"],
  ] as const)("%s", (status, text, tone) => {
    expect(logoStatusCopy(status)).toEqual({ text, tone });
  });

  it("an unknown or missing status never leaks the raw value", () => {
    for (const s of [null, undefined, "SOMETHING_NEW"]) {
      expect(logoStatusCopy(s).text).not.toMatch(/[A-Z]{4,}_[A-Z]/);
    }
  });
});
