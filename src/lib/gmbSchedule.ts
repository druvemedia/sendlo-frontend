import { z } from "zod";
import type { GmbPost, GmbPostRescheduleInput, GmbPostSchedule, GmbPostScheduleInput, GmbPostScheduleStatus } from "@/types/gmb";

/**
 * GMB-10H-3: the one-time schedule dialog's form model and the eligibility read used to decide which
 * schedule action(s) `post-schedule.tsx` shows. Deliberately NOT a second scheduling engine — every rule
 * that actually decides whether a schedule request succeeds lives in the backend
 * (`gmb_post_schedule_service.py`); this only decides which BUTTON to show, and builds the exact request
 * body the backend's own `GmbPostScheduleRequest`/`GmbPostRescheduleRequest` Pydantic models expect
 * (`scheduled_for_local`, `time_zone`, and — reschedule only — `version`; nothing else, ever).
 */

/** Only an APPROVED Update post with no already-active schedule can be scheduled — mirrors
 * `GmbPostScheduleService._validated_intent`'s own gate exactly (workflow_status !== APPROVED is a 409;
 * post_type !== UPDATE is a 422). `post.schedule` is already `null` for "no active schedule" per the
 * backend's own embedding rule (a CANCELLED schedule is never surfaced there either) — see
 * `useGmbSchedule.ts`'s own docstring. */
export function canCreateSchedule(post: Pick<GmbPost, "workflow_status" | "post_type" | "schedule">): boolean {
  return post.post_type === "UPDATE" && post.workflow_status === "APPROVED" && !post.schedule;
}

/** Only a SCHEDULED schedule can be rescheduled or cancelled — every other status has "already ended" or
 * is mid-publish (`gmb_post_schedule_service.py`'s `reschedule`/`cancel`: PUBLISHING is a distinct 409;
 * anything else non-SCHEDULED is "already ended (...) and cannot be rescheduled/cancelled"). */
export function canModifySchedule(schedule: GmbPostSchedule | null): boolean {
  return schedule?.status === "SCHEDULED";
}

/** A short, backend-state-driven explanation for why scheduling isn't available right now — never
 * invents a reason the response doesn't support; reads only `workflow_status`/`post_type`, the same
 * fields `canCreateSchedule` itself gates on. */
export function scheduleUnavailableReason(post: Pick<GmbPost, "workflow_status" | "post_type">): string | null {
  if (post.post_type !== "UPDATE") return "Only Update posts can be scheduled.";
  if (post.workflow_status === "APPROVED") return null;
  return "Approve this post to schedule it.";
}

/* ------------------------------------------------------------------------------------ dialog form */

export const scheduleFormSchema = z.object({
  date: z.string().min(1, "Choose a date."),
  time: z.string().min(1, "Choose a time."),
  time_zone: z.string().min(1, "Choose a timezone."),
});
export type ScheduleFormValues = z.infer<typeof scheduleFormSchema>;

/** `YYYY-MM-DD` from `<input type="date">`, `HH:MM` from `<input type="time">` (no `step`, so no
 * seconds) — joined with a literal "T" this is EXACTLY `LOCAL_TIME_PATTERN`
 * (`^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$`, `gmb-service/app/services/schedule_time.py`), so no reformatting
 * or timezone conversion happens here at all. */
function joinLocal(date: string, time: string): string {
  return `${date}T${time}`;
}

/** The exact `POST /gmb/posts/{id}/schedule` body — only `scheduled_for_local`/`time_zone`, nothing
 * else (the backend's `GmbPostScheduleRequest` is `extra="forbid"`). */
export function buildScheduleInput(values: ScheduleFormValues): GmbPostScheduleInput {
  return { scheduled_for_local: joinLocal(values.date, values.time), time_zone: values.time_zone };
}

/** The exact `PUT /gmb/posts/{id}/schedule` body — the create body plus the CURRENT schedule's `version`
 * (`GmbPostRescheduleRequest` extends the create request with one extra required field). */
export function buildRescheduleInput(values: ScheduleFormValues, version: number): GmbPostRescheduleInput {
  return { ...buildScheduleInput(values), version };
}

/**
 * Starting form values. Reschedule mode pre-fills from the EXISTING schedule's own
 * `scheduled_for_local`/`time_zone` (never re-derived from `scheduled_for`/`utc_offset` — those are UTC-
 * side, computed fields; the local snapshot is the one the owner actually chose and the one the backend
 * itself treats as display-authoritative). Create mode starts empty except for the timezone, which
 * defaults to the location's own business-context `time_zone` when the backend has one — never inferred
 * from the address or the browser (an explicit "use my timezone" suggestion, if offered at all, is
 * `GmbTimezoneSelect`'s own opt-in control, not this default).
 */
export function scheduleToFormValues(schedule: GmbPostSchedule | null, contextTimeZone: string | null): ScheduleFormValues {
  if (schedule) {
    const [date, time] = schedule.scheduled_for_local.split("T");
    return { date: date ?? "", time: time ?? "", time_zone: schedule.time_zone };
  }
  return { date: "", time: "", time_zone: contextTimeZone ?? "" };
}

/* --------------------------------------------------------------------- advisory-only UX validation */

/** `GMB_POST_SCHEDULE_MIN_LEAD_SECONDS` / `GMB_POST_SCHEDULE_MAX_WINDOW_DAYS` defaults
 * (`gmb-service/app/core/config.py`) — used ONLY for the soft, non-blocking hint below. The backend's
 * own check is authoritative and uses DATABASE time in the request's real IANA zone; this is a rough,
 * browser-local approximation (it parses the typed date/time as the DEVICE's own local zone, which may
 * not be the zone the owner picked) purely to catch an obviously-wrong entry before a round trip — it
 * never blocks submission and is never treated as validation. */
export const ADVISORY_MIN_LEAD_MINUTES = 5;
export const ADVISORY_MAX_WINDOW_DAYS = 30;

/** A soft hint string, or `null` when there's nothing to flag (including whenever the typed value can't
 * be parsed at all — never guesses). Never authoritative; see this file's own header. */
export function advisoryScheduleHint(date: string, time: string): string | null {
  if (!date || !time) return null;
  const parsed = new Date(joinLocal(date, time));
  if (Number.isNaN(parsed.getTime())) return null;
  const now = new Date();
  const minLead = new Date(now.getTime() + ADVISORY_MIN_LEAD_MINUTES * 60_000);
  const maxWindow = new Date(now.getTime() + ADVISORY_MAX_WINDOW_DAYS * 24 * 60 * 60_000);
  if (parsed < minLead) return `This looks like it's less than ${ADVISORY_MIN_LEAD_MINUTES} minutes away (based on this device's own clock).`;
  if (parsed > maxWindow) return `This looks like it's more than ${ADVISORY_MAX_WINDOW_DAYS} days away.`;
  return null;
}

/* ---------------------------------------------------------------------------- schedule status labels */

/** A SEPARATE presentation map from post workflow / image / Google-media / series state — see
 * `post-schedule-status-badge.tsx`'s own header for why these are never merged. */
const SCHEDULE_STATUS_LABELS: Record<GmbPostScheduleStatus, string> = {
  SCHEDULED: "Scheduled",
  PUBLISHING: "Publishing…",
  PUBLISHED: "Published",
  FAILED: "Failed",
  UNKNOWN: "Outcome unknown",
  MISSED: "Missed",
  CANCELLED: "Cancelled",
};

export function scheduleStatusLabel(status: GmbPostScheduleStatus | string | null | undefined): string {
  if (!status) return "Not scheduled";
  return (SCHEDULE_STATUS_LABELS as Record<string, string>)[status] ?? status;
}
