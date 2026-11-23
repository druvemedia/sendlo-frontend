import { ApiError } from "@/services/error";
import type {
  GmbActionDismissReason,
  GmbActionFix,
  GmbActionFixWorkflowKey,
  GmbActionStatus,
  GmbActionVerification,
  GmbActionView,
  GmbAuditScheduleInterval,
  GmbAuditScheduleWeekday,
} from "@/types/gmb";

/* GMB-AUDIT-5: copy for the Action Center and recurring audits. User-facing text only — raw server messages are
 * never shown. */

export const ACTION_VIEWS: Array<{ value: GmbActionView; label: string }> = [
  { value: "open", label: "To do" },
  { value: "completed", label: "Marked done" },
  { value: "fixed", label: "Verified fixed" },
  { value: "dismissed", label: "Dismissed" },
];

export const ACTION_STATUS_LABELS: Record<GmbActionStatus, string> = {
  OPEN: "To do",
  IN_PROGRESS: "In progress",
  COMPLETED: "Marked done",
  DISMISSED: "Dismissed",
};

export const DISMISS_REASON_LABELS: Record<GmbActionDismissReason, string> = {
  NOT_APPLICABLE: "Doesn't apply to my business",
  ALREADY_HANDLED: "Already handled elsewhere",
  NOT_A_PRIORITY: "Not a priority right now",
};

/** One honest line about what audits say — never implies the owner's "done" means "fixed". */
export function verificationText(verification: GmbActionVerification, status: GmbActionStatus): string | null {
  if (verification === "VERIFIED_FIXED") return "Verified fixed by a later audit";
  if (verification === "STILL_DETECTED" && status === "COMPLETED") return "You marked this done, but the latest audit still found it";
  if (verification === "STILL_DETECTED") return "Still found in the latest audit";
  if (status === "COMPLETED") return "Not re-checked yet — the next audit will confirm it";
  return null;
}

export function actionErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "That change couldn't be saved. Check your connection and try again.";
  if (error.status === 404) return "This action isn't available any more — actions are kept as long as their audit results (30 days).";
  if (error.status === 409 && error.code === "ACTION_VERIFIED_FIXED") return "A later audit already verified this as fixed.";
  if (error.status === 409 && error.code === "VERSION_CONFLICT") return "This action was changed elsewhere. It has been refreshed — try again.";
  if (error.status === 409) return "That change isn't possible from the action's current state.";
  if (error.status === 429) return "Too many changes in a short time. Please try again in a minute.";
  return "That change couldn't be saved. Please try again.";
}

/* ------------------------------------------------------------------------ fix guidance (GMB-AUTOFIX-P1) */

/** The `/gmb` workspace sections a fix can open (a subset of `GmbSection`). */
export type FixWorkflowSection = "reviews" | "posts" | "post-series" | "locations";

/** Where each Sendlo workflow lives in the web `/gmb` workspace. `null` = not in the web app (photo upload is in the
 * Sendlo mobile app); "reconnect" starts the existing reconnect flow instead of navigating. Business details,
 * services and reply automation are all on the location's page (Locations section). */
export const FIX_WORKFLOW_SECTIONS: Record<GmbActionFixWorkflowKey, FixWorkflowSection | "reconnect" | null> = {
  REVIEW_REPLIES: "reviews",
  REVIEW_AUTOMATION: "locations",
  POSTS: "posts",
  POST_SERIES: "post-series",
  LOCATION_PHOTOS: null,
  OWNER_SERVICES: "locations",
  BUSINESS_CONTEXT: "locations",
  GOOGLE_RECONNECT: "reconnect",
};

export type FixWorkflowTarget =
  | { kind: "section"; section: FixWorkflowSection; label: string }
  | { kind: "reconnect"; label: string }
  | { kind: "mobile-only"; label: string };

/** The web target of an action's workflow, or null when there is none to offer: no workflow, the feature is switched
 * off on this deployment, or a key this build doesn't know (a newer backend). */
export function fixWorkflowTarget(fix: GmbActionFix | undefined): FixWorkflowTarget | null {
  const w = fix?.workflow;
  if (!w || !w.available || !Object.prototype.hasOwnProperty.call(FIX_WORKFLOW_SECTIONS, w.key)) return null;
  const target = FIX_WORKFLOW_SECTIONS[w.key as GmbActionFixWorkflowKey];
  if (target === "reconnect") return { kind: "reconnect", label: w.label };
  if (target === null) return { kind: "mobile-only", label: w.label };
  return { kind: "section", section: target, label: w.label };
}

/** Google's own Business Profile entry point. The server sends it too; only this exact URL is ever linked. */
export const GOOGLE_BUSINESS_PROFILE_URL = "https://business.google.com/";

/* ----------------------------------------------------------------------------- schedules */

export const SCHEDULE_INTERVAL_LABELS: Record<GmbAuditScheduleInterval, string> = {
  1: "Every week",
  2: "Every 2 weeks",
  4: "Every 4 weeks",
};

export const WEEKDAY_LABELS: Record<GmbAuditScheduleWeekday, string> = {
  MON: "Monday",
  TUE: "Tuesday",
  WED: "Wednesday",
  THU: "Thursday",
  FRI: "Friday",
  SAT: "Saturday",
  SUN: "Sunday",
};

const PAUSE_REASONS: Record<string, string> = {
  OWNER: "Paused by you.",
  ACCOUNT_DISCONNECTED: "Paused because the Google account isn't connected. Reconnect Google, then resume.",
  LOCATION_CONTENT_EXPIRED: "Paused because this profile needs refreshing. Refresh your locations, then resume.",
  LOCATION_UNAVAILABLE: "Paused because this location is no longer on your Google account.",
  CONSECUTIVE_FAILURES: "Paused after several scheduled audits in a row couldn't finish. Resume to try again.",
};

export function pauseReasonText(reason: string | null): string {
  return (reason && PAUSE_REASONS[reason]) || "Paused.";
}

const RUN_STATUS: Record<string, string> = {
  QUEUED: "Started — the audit is queued or running",
  COMPLETED: "Completed",
  PARTIAL: "Completed with limited data",
  FAILED: "Couldn't complete",
  SKIPPED: "Skipped",
  WITHDRAWN: "Not run — the schedule was paused or cancelled before it started",
};

const RUN_REASONS: Record<string, string> = {
  audit_already_running: "another audit was already running",
  slot_already_queued: "this run was already queued",
  account_disconnected: "the Google account wasn't connected",
  location_content_expired: "the profile needed refreshing",
  location_unavailable: "the location wasn't available",
  no_google_data: "Google returned no usable data",
  google_auth_failed: "Google access had expired",
  max_attempts_exceeded: "it was retried and still couldn't finish",
  internal_error: "an internal error",
  schedule_paused: "the schedule was paused",
  schedule_cancelled: "the schedule was cancelled",
};

export function lastRunText(status: string | null, reason: string | null): string {
  if (!status) return "No scheduled audit has run yet";
  const base = RUN_STATUS[status] ?? status;
  const why = reason ? RUN_REASONS[reason] : undefined;
  return why && status !== "WITHDRAWN" ? `${base} — ${why}` : base;
}

export function scheduleErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "The schedule couldn't be saved. Check your connection and try again.";
  switch (error.code) {
    case "SCHEDULES_DISABLED":
      return "Recurring audits aren't available yet.";
    case "SCHEDULE_EXISTS":
      return "This location already has a recurring audit.";
    case "SCHEDULE_LIMIT_REACHED":
      return "You've reached the maximum number of recurring audits. Cancel one to add another.";
    case "ACCOUNT_DISCONNECTED":
      return "The Google account for this location isn't connected. Reconnect Google first.";
    case "LOCATION_CONTENT_EXPIRED":
      return "This profile needs refreshing. Refresh your locations first.";
    case "VERSION_CONFLICT":
      return "This schedule was changed elsewhere. It has been refreshed — try again.";
    case "SCHEDULE_CANCELLED":
    case "INVALID_SCHEDULE_STATE":
      return "That isn't possible in the schedule's current state.";
  }
  if (error.status === 422) return "Check the schedule details and try again.";
  if (error.status === 404) return "This schedule isn't available any more.";
  if (error.status === 429) return "Too many changes in a short time. Please try again in a minute.";
  return "The schedule couldn't be saved. Please try again.";
}

/** "Mon 12 Oct 2026, 09:00 (Asia/Kolkata)" from the server's local string — never re-interpreted in the
 * browser's zone. */
export function scheduleLocalText(local: string | null, timeZone: string): string | null {
  if (!local) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const day = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return `${day}, ${m[4]}:${m[5]} (${timeZone})`;
}
