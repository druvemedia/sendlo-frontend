import { z } from "zod";
import { CTA_ACTION_TYPES, POST_CTA_TEXT_MAX, ctaRequiresUrl, validateCtaUrl, type CtaChoice } from "@/lib/gmbPost";
import type {
  GmbCtaActionType,
  GmbPostGenerationBlockReason,
  GmbPostSeries,
  GmbPostSeriesApprovalMode,
  GmbPostSeriesCreateInput,
  GmbPostSeriesFrequencyUnit,
  GmbPostSeriesOccurrence,
  GmbPostSeriesOccurrenceStatus,
  GmbPostSeriesPausedReason,
  GmbPostSeriesStatus,
  GmbPostSeriesTemplate,
  GmbPostSeriesTemplatePatch,
  GmbPostSeriesTopicMode,
  GmbPostSeriesUpdateInput,
  GmbPostSeriesWeekday,
} from "@/types/gmb";

/**
 * GMB-10H-4: recurring post series. Every rule that actually decides whether a series/pattern is valid
 * lives in the backend (`gmb_post_series_service.py::validate_template`,
 * `series_recurrence.py::validate_pattern`) — this file only (a) builds the exact request bodies those
 * two functions expect, (b) offers ADVISORY client-side mirrors of their STRUCTURAL bounds (interval
 * ranges, weekday requirements, end-condition exclusivity) so the form can guide the owner before a
 * round trip, and (c) presents already-returned server state. Nothing here computes a future occurrence
 * date, resolves a DST transition, or decides materialization — that is exclusively the backend's.
 */

/* ------------------------------------------------------------------------------- backend-mirrored bounds */

/** `series_recurrence.py`'s own constants — mirrored here ONLY for client-side advisory bounds (min/max
 * on the number inputs, an early message before the round trip). The backend re-validates regardless. */
export const DAY_INTERVAL_MAX = 30;
export const WEEK_INTERVAL_MAX = 4;
export const MAX_OCCURRENCES = 366;

/* ---------------------------------------------------------------------------------- recurrence mode UX */

/** Presentation-only grouping of the real `frequency_unit`/`interval`/`weekdays` fields into the four
 * friendly choices the phase brief asks for. Converting a mode back to the real fields (`resolvePattern`
 * below) is the ONLY place that mapping happens — never a second recurrence engine, just a label. */
export type RecurrenceMode = "DAILY" | "ALTERNATE" | "WEEKLY" | "CUSTOM";

export const RECURRENCE_MODE_LABELS: Record<RecurrenceMode, string> = {
  DAILY: "Every day",
  ALTERNATE: "Every other day",
  WEEKLY: "Weekly on selected days",
  CUSTOM: "Custom interval",
};

/** The exact backend weekday values — never localize these into display strings used AS the API value. */
export const WEEKDAYS: readonly GmbPostSeriesWeekday[] = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
export const WEEKDAY_LABELS: Record<GmbPostSeriesWeekday, string> = {
  MON: "Mon",
  TUE: "Tue",
  WED: "Wed",
  THU: "Thu",
  FRI: "Fri",
  SAT: "Sat",
  SUN: "Sun",
};

/** Reads an existing series' `frequency_unit`/`interval`/`weekdays` back into the friendly mode the
 * create/edit form starts on — the inverse of `resolvePattern`. Anything that isn't exactly DAY/1,
 * DAY/2, or WEEK/1 is presented as "Custom interval" (which itself still only ever produces one of the
 * four backend-supported shapes — see `resolvePattern`). */
export function detectRecurrenceMode(frequencyUnit: GmbPostSeriesFrequencyUnit, interval: number): RecurrenceMode {
  if (frequencyUnit === "DAY" && interval === 1) return "DAILY";
  if (frequencyUnit === "DAY" && interval === 2) return "ALTERNATE";
  if (frequencyUnit === "WEEK" && interval === 1) return "WEEKLY";
  return "CUSTOM";
}

/* -------------------------------------------------------------------------------------- end condition UX */

export type EndConditionMode = "NEVER" | "END_DATE" | "MAX_OCCURRENCES";

export function detectEndConditionMode(endDate: string | null, maxOccurrences: number | null): EndConditionMode {
  if (endDate) return "END_DATE";
  if (maxOccurrences) return "MAX_OCCURRENCES";
  return "NEVER";
}

/* ------------------------------------------------------------------------------------------- form model */

export interface SeriesFormValues {
  mode: RecurrenceMode;
  /** Only meaningful when `mode === "CUSTOM"`. */
  custom_unit: GmbPostSeriesFrequencyUnit;
  custom_interval: string;
  /** Meaningful for WEEKLY, and for CUSTOM when `custom_unit === "WEEK"`. */
  weekdays: GmbPostSeriesWeekday[];
  local_time: string;
  time_zone: string;
  /** Read-only once a series exists (the backend forbids editing it) — still part of the form model so
   * create and edit share one component; the edit form renders it disabled. */
  start_date: string;
  end_mode: EndConditionMode;
  end_date: string;
  max_occurrences: string;
  topic_mode: GmbPostSeriesTopicMode;
  topic: string;
  details: string;
  cta_text: string;
  cta_action_type: CtaChoice;
  cta_url: string;
  /** GMB-12H-2: MANUAL unless the owner explicitly switches the series to automatic approval. */
  approval_mode: GmbPostSeriesApprovalMode;
}

const TOPIC_MAX = 255;
const DETAILS_MAX = 1000;

export const seriesFormSchema = z
  .object({
    mode: z.enum(["DAILY", "ALTERNATE", "WEEKLY", "CUSTOM"]),
    custom_unit: z.enum(["DAY", "WEEK"]),
    custom_interval: z.string(),
    weekdays: z.array(z.enum(["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"])),
    local_time: z.string().min(1, "Choose a time."),
    time_zone: z.string().min(1, "Choose a timezone."),
    start_date: z.string().min(1, "Choose a start date."),
    end_mode: z.enum(["NEVER", "END_DATE", "MAX_OCCURRENCES"]),
    end_date: z.string(),
    max_occurrences: z.string(),
    topic_mode: z.enum(["AUTO", "MANUAL"]),
    topic: z.string().max(TOPIC_MAX, `The topic can be at most ${TOPIC_MAX} characters.`),
    details: z.string().max(DETAILS_MAX, `Details can be at most ${DETAILS_MAX} characters.`),
    cta_text: z.string().max(POST_CTA_TEXT_MAX, `The CTA text can be at most ${POST_CTA_TEXT_MAX} characters.`),
    cta_action_type: z.enum(["NONE", ...CTA_ACTION_TYPES]),
    cta_url: z.string(),
    approval_mode: z.enum(["MANUAL", "AUTO"]),
  })
  .superRefine((v, ctx) => {
    const unit = v.mode === "CUSTOM" ? v.custom_unit : v.mode === "WEEKLY" ? "WEEK" : "DAY";
    if (v.mode === "CUSTOM") {
      const n = Number(v.custom_interval);
      const max = unit === "DAY" ? DAY_INTERVAL_MAX : WEEK_INTERVAL_MAX;
      if (!Number.isInteger(n) || n < 1 || n > max) {
        ctx.addIssue({ code: "custom", path: ["custom_interval"], message: `Enter a whole number between 1 and ${max}.` });
      }
    }
    if (unit === "WEEK" && v.weekdays.length === 0) {
      ctx.addIssue({ code: "custom", path: ["weekdays"], message: "Choose at least one day of the week." });
    }
    if (v.end_mode === "END_DATE") {
      if (!v.end_date) ctx.addIssue({ code: "custom", path: ["end_date"], message: "Choose an end date." });
      else if (v.end_date < v.start_date) {
        ctx.addIssue({ code: "custom", path: ["end_date"], message: "The end date can't be before the start date." });
      }
    }
    if (v.end_mode === "MAX_OCCURRENCES") {
      const n = Number(v.max_occurrences);
      if (!Number.isInteger(n) || n < 1 || n > MAX_OCCURRENCES) {
        ctx.addIssue({ code: "custom", path: ["max_occurrences"], message: `Enter a whole number between 1 and ${MAX_OCCURRENCES}.` });
      }
    }
    if (v.topic_mode === "MANUAL" && v.topic.trim() === "") {
      ctx.addIssue({ code: "custom", path: ["topic"], message: "Enter a topic, or switch to automatic topics." });
    }
    const urlError = validateCtaUrl({ cta_action_type: v.cta_action_type, cta_url: v.cta_url });
    if (urlError) ctx.addIssue({ code: "custom", path: ["cta_url"], message: urlError });
  });

/** The real `frequency_unit`/`interval`/`weekdays` a friendly mode resolves to — the ONLY place this
 * mapping happens, and it only ever produces one of the four backend-supported shapes (contract:
 * DAILY, ALTERNATE, weekly-on-weekdays, or CUSTOM DAY 1–30 / WEEK 1–4 + weekdays). */
function resolvePattern(values: SeriesFormValues): { frequency_unit: GmbPostSeriesFrequencyUnit; interval: number; weekdays: GmbPostSeriesWeekday[] } {
  switch (values.mode) {
    case "DAILY":
      return { frequency_unit: "DAY", interval: 1, weekdays: [] };
    case "ALTERNATE":
      return { frequency_unit: "DAY", interval: 2, weekdays: [] };
    case "WEEKLY":
      return { frequency_unit: "WEEK", interval: 1, weekdays: values.weekdays };
    case "CUSTOM":
      return {
        frequency_unit: values.custom_unit,
        interval: Number(values.custom_interval),
        weekdays: values.custom_unit === "WEEK" ? values.weekdays : [],
      };
  }
}

function resolveEndCondition(values: SeriesFormValues): { end_date: string | null; max_occurrences: number | null } {
  switch (values.end_mode) {
    case "END_DATE":
      return { end_date: values.end_date, max_occurrences: null };
    case "MAX_OCCURRENCES":
      return { end_date: null, max_occurrences: Number(values.max_occurrences) };
    case "NEVER":
      return { end_date: null, max_occurrences: null };
  }
}

function buildTemplate(values: SeriesFormValues): GmbPostSeriesTemplate {
  const type: GmbCtaActionType | null = values.cta_action_type === "NONE" ? null : values.cta_action_type;
  return {
    topic_mode: values.topic_mode,
    topic: values.topic_mode === "MANUAL" ? values.topic.trim() || null : null,
    details: values.details.trim() || null,
    cta_text: values.cta_text.trim() || null,
    cta_action_type: type,
    cta_url: type !== null && ctaRequiresUrl(type) ? values.cta_url.trim() : null,
  };
}

/** The exact `POST /gmb/locations/{id}/post-series` body. */
export function buildCreateInput(values: SeriesFormValues): GmbPostSeriesCreateInput {
  const pattern = resolvePattern(values);
  const end = resolveEndCondition(values);
  return {
    frequency_unit: pattern.frequency_unit,
    interval: pattern.interval,
    weekdays: pattern.weekdays,
    local_time: values.local_time,
    time_zone: values.time_zone,
    start_date: values.start_date,
    end_date: end.end_date,
    max_occurrences: end.max_occurrences,
    template: buildTemplate(values),
    // GMB-12H-2: sent only for AUTO — a MANUAL create stays byte-for-byte what it was (the backend default).
    ...(values.approval_mode === "AUTO" ? { approval_mode: "AUTO" as const } : {}),
  };
}

function sameWeekdays(a: GmbPostSeriesWeekday[], b: GmbPostSeriesWeekday[]): boolean {
  if (a.length !== b.length) return false;
  const bs = new Set(b);
  return a.every((d) => bs.has(d));
}

function buildTemplatePatch(values: SeriesFormValues, original: GmbPostSeriesTemplate): GmbPostSeriesTemplatePatch | undefined {
  const next = buildTemplate(values);
  const patch: GmbPostSeriesTemplatePatch = {};
  let changed = false;
  (Object.keys(next) as (keyof GmbPostSeriesTemplate)[]).forEach((key) => {
    if (next[key] !== original[key]) {
      (patch as Record<string, unknown>)[key] = next[key];
      changed = true;
    }
  });
  return changed ? patch : undefined;
}

/**
 * The exact `PUT /gmb/post-series/{id}` body — only fields that actually changed from `original`, plus
 * the required `version` (`exclude_unset` partial merge, same convention as `ContextForm`'s own save).
 * `start_date` is never included (the backend forbids it as an extra field). When both `end_date` and
 * `max_occurrences` change together (switching end-condition mode), both are sent explicitly — the
 * backend accepts that exactly as it would an implicit auto-clear of the other (verified against
 * `GmbPostSeriesService.update`'s own handling of the two keys).
 */
export function buildUpdateInput(values: SeriesFormValues, original: GmbPostSeries): GmbPostSeriesUpdateInput {
  const pattern = resolvePattern(values);
  const end = resolveEndCondition(values);
  const changes: GmbPostSeriesUpdateInput = { version: original.version };
  if (pattern.frequency_unit !== original.frequency_unit) changes.frequency_unit = pattern.frequency_unit;
  if (pattern.interval !== original.interval) changes.interval = pattern.interval;
  if (!sameWeekdays(pattern.weekdays, original.weekdays)) changes.weekdays = pattern.weekdays;
  if (values.local_time !== original.local_time) changes.local_time = values.local_time;
  if (values.time_zone !== original.time_zone) changes.time_zone = values.time_zone;
  if (end.end_date !== original.end_date) changes.end_date = end.end_date;
  if (end.max_occurrences !== original.max_occurrences) changes.max_occurrences = end.max_occurrences;
  const templatePatch = buildTemplatePatch(values, original.template);
  if (templatePatch) changes.template = templatePatch;
  if (values.approval_mode !== (original.approval_mode ?? "MANUAL")) changes.approval_mode = values.approval_mode;
  return changes;
}

/** Starting form values — create mode (`series === null`) defaults to Daily, 09:00, no end condition,
 * automatic topics, and the location's own context timezone when known (never inferred any other way —
 * matches `scheduleToFormValues`'s own rule in `gmbSchedule.ts`). Edit mode reads every field back from
 * the real series, including `start_date` (shown, never sent). */
export function seriesToFormValues(series: GmbPostSeries | null, contextTimeZone: string | null): SeriesFormValues {
  if (series) {
    return {
      mode: detectRecurrenceMode(series.frequency_unit, series.interval),
      custom_unit: series.frequency_unit,
      custom_interval: String(series.interval),
      weekdays: series.weekdays,
      local_time: series.local_time,
      time_zone: series.time_zone,
      start_date: series.start_date,
      end_mode: detectEndConditionMode(series.end_date, series.max_occurrences),
      end_date: series.end_date ?? "",
      max_occurrences: series.max_occurrences ? String(series.max_occurrences) : "",
      topic_mode: series.template.topic_mode,
      topic: series.template.topic ?? "",
      details: series.template.details ?? "",
      cta_text: series.template.cta_text ?? "",
      cta_action_type: series.template.cta_action_type ?? "NONE",
      cta_url: series.template.cta_url ?? "",
      approval_mode: series.approval_mode ?? "MANUAL",
    };
  }
  return {
    mode: "DAILY",
    custom_unit: "DAY",
    custom_interval: "1",
    weekdays: [],
    local_time: "09:00",
    time_zone: contextTimeZone ?? "",
    start_date: "",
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
}

/* --------------------------------------------------------------------------------------- eligibility */

/** Only an ACTIVE series can be edited/paused (`gmb_post_series_service.py::update`/`pause`). */
export function canEditSeries(series: Pick<GmbPostSeries, "status">): boolean {
  return series.status === "ACTIVE";
}
export function canPauseSeries(series: Pick<GmbPostSeries, "status">): boolean {
  return series.status === "ACTIVE";
}
/** Only a PAUSED series can be resumed — CANCELLED/COMPLETED cannot (`resume`'s own 409). */
export function canResumeSeries(series: Pick<GmbPostSeries, "status">): boolean {
  return series.status === "PAUSED";
}
/** A COMPLETED series cannot be cancelled — nothing left for it to do (`cancel`'s own 409). Every other
 * status (ACTIVE, PAUSED, and an already-CANCELLED one, idempotently) can be. */
export function canCancelSeries(series: Pick<GmbPostSeries, "status">): boolean {
  return series.status !== "COMPLETED";
}

/** Only these occurrence statuses are still "open" enough to skip — mirrors
 * `GmbPostSeriesService.skip`'s own gate (PUBLISHING/PUBLISHED/every other terminal status are all
 * rejected with their own distinct 409 message). */
const SKIPPABLE_OCCURRENCE_STATUSES: ReadonlySet<GmbPostSeriesOccurrenceStatus> = new Set([
  "PENDING_GENERATION",
  "GENERATING",
  "AWAITING_APPROVAL",
  "SCHEDULED",
]);
export function canSkipOccurrence(status: GmbPostSeriesOccurrenceStatus): boolean {
  return SKIPPABLE_OCCURRENCE_STATUSES.has(status);
}

/* ------------------------------------------------------------------------------- presentation labels */

/** SEPARATE from series status / occurrence status (below) and from every other GMB state map
 * (`gmbSchedule.ts`'s schedule-status labels, `gmbPostMedia.ts`'s image/Google-media labels,
 * `workflow-status-badge.tsx`'s post-workflow labels) — see this file's own header and the phase
 * brief's explicit "do not merge" instruction. */
const SERIES_STATUS_LABELS: Record<GmbPostSeriesStatus, string> = {
  ACTIVE: "Active",
  PAUSED: "Paused",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};
export function seriesStatusLabel(status: GmbPostSeriesStatus | string | null | undefined): string {
  if (!status) return "Unknown";
  return (SERIES_STATUS_LABELS as Record<string, string>)[status] ?? status;
}

/** Faithful to whatever `paused_reason` the backend actually returned — never a guess, never shown for
 * a non-PAUSED series (the type itself is `null` whenever `status !== "PAUSED"`). */
const PAUSED_REASON_LABELS: Record<GmbPostSeriesPausedReason, string> = {
  OWNER: "Paused by you",
  LOCATION_CONTENT_EXPIRED: "Paused — location data expired",
  LOCATION_DISABLED: "Paused — location not enabled",
  ACCOUNT_DISCONNECTED: "Paused — Google account disconnected",
  CONSECUTIVE_FAILURES: "Paused — repeated publishing failures",
  NO_APPROVALS: "Paused — drafts aren't being approved",
};
/** GMB-12H-2: how a series' drafts get approved, as shown on its detail page. */
export function approvalModeLabel(mode: GmbPostSeriesApprovalMode | string | null | undefined): string {
  return mode === "AUTO" ? "Automatic (posts that pass the automatic checks are approved for you)" : "You approve every post";
}

export function pausedReasonLabel(reason: GmbPostSeriesPausedReason | string | null | undefined): string | null {
  if (!reason) return null;
  return (PAUSED_REASON_LABELS as Record<string, string>)[reason] ?? reason;
}

const OCCURRENCE_STATUS_LABELS: Record<GmbPostSeriesOccurrenceStatus, string> = {
  PENDING_GENERATION: "Waiting to generate",
  GENERATING: "Generating…",
  AWAITING_APPROVAL: "Awaiting approval",
  SCHEDULED: "Scheduled",
  PUBLISHING: "Publishing…",
  PUBLISHED: "Published",
  FAILED: "Failed",
  UNKNOWN: "Outcome unknown",
  GENERATION_FAILED: "Generation failed",
  EXPIRED: "Expired",
  SKIPPED: "Skipped",
  CANCELLED: "Cancelled",
  MISSED: "Missed",
};
export function occurrenceStatusLabel(status: GmbPostSeriesOccurrenceStatus | string | null | undefined): string {
  if (!status) return "Unknown";
  return (OCCURRENCE_STATUS_LABELS as Record<string, string>)[status] ?? status;
}

/** GMB-11F: plain-language, actionable text for each known pre-generation block code. */
const GENERATION_BLOCK_MESSAGES: Record<GmbPostGenerationBlockReason, string> = {
  NO_TOPIC_AVAILABLE:
    "Generation blocked: no topic is available for this Auto series. Add services in Sendlo or sync services from your Google Business Profile, or edit the series to set a manual topic.",
  // GMB-12G-1/12G-4: a MANUAL series topic the AI judged unrelated to the business (no retry: it's deterministic).
  TOPIC_UNRELATED:
    "Generation blocked: this series' topic doesn't appear to relate to this business. Edit the series to use a topic connected to your services, customers, seasonal advice, or business expertise.",
};

/** The explanation to show under an occurrence's status: the message for a known pre-generation block code,
 * otherwise the backend's own `failure_message` verbatim (unknown codes and every AI/content failure). */
export function occurrenceFailureText(
  occurrence: Pick<GmbPostSeriesOccurrence, "failure_message" | "generation_block_reason">,
): string | null {
  const code = occurrence.generation_block_reason;
  if (code && code in GENERATION_BLOCK_MESSAGES) return GENERATION_BLOCK_MESSAGES[code as GmbPostGenerationBlockReason];
  return occurrence.failure_message || null;
}

/** A short, human recurrence summary from the real fields only — e.g. "Every day at 09:00",
 * "Weekly on Mon, Wed, Fri at 14:00", "Every 3 days at 09:00". Never derives a NEXT date. */
export function recurrenceSummary(series: Pick<GmbPostSeries, "frequency_unit" | "interval" | "weekdays" | "local_time">): string {
  const at = `at ${series.local_time}`;
  if (series.frequency_unit === "DAY") {
    if (series.interval === 1) return `Every day ${at}`;
    if (series.interval === 2) return `Every other day ${at}`;
    return `Every ${series.interval} days ${at}`;
  }
  const days = series.weekdays.map((d) => WEEKDAY_LABELS[d]).join(", ") || "no days selected";
  if (series.interval === 1) return `Weekly on ${days} ${at}`;
  return `Every ${series.interval} weeks on ${days} ${at}`;
}

/** A short, factual end-condition summary — never counts or predicts occurrences locally. */
export function endConditionSummary(series: Pick<GmbPostSeries, "end_date" | "max_occurrences">): string {
  if (series.end_date) return `Ends ${series.end_date}`;
  if (series.max_occurrences) return `Ends after ${series.max_occurrences} post${series.max_occurrences === 1 ? "" : "s"}`;
  return "No end date";
}
