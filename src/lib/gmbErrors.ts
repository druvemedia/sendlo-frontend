import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

/**
 * GMB-HARDEN-2B: service-level `ValidationException` messages (`errors[0]` with no `field` — the
 * `{code:"VALIDATION_ERROR", message}` shape, contract §6) are internal prose, not owner-facing copy.
 * Most follow one of two exact shapes, transcribed from the gmb-service source (backend
 * cb7f729/746f7ad, `services/gmb_reply_generation_service.py`, `services/gmb_post_publishing_service.py`,
 * `services/automation_settings_service.py`, `services/gmb_post_generation_service.py`, and — added
 * GMB-10H-3 — `services/gmb_post_schedule_service.py`'s, and — added GMB-10H-4 —
 * `services/gmb_post_series_service.py`'s / `services/series_recurrence.py`'s — STATIC (non-dynamic-
 * content) messages only; see the STANDALONE_MESSAGES entries below for which ones and why the dynamic
 * ones are deliberately NOT added — every `raise ValidationException(...)` call site in gmb-service,
 * confirmed by grep, none omitted):
 *
 *   1. "<prefix> (<reason>)"  — reason is one of the tokens `_validate_basic_shape` /
 *      `validate_edited_optional_field` / `validate_structured_cta` (services/ai/{reply,post}_validation.py)
 *      return: "empty" | "too_short" | "too_long" | "control_chars" for text fields, or the CTA-specific
 *      "url_without_action_type" | "invalid_action_type" | "url_required_for_action_type" |
 *      "url_must_be_absent_for_call" | "invalid_url_scheme" | "url_too_long" for the structured CTA.
 *   2. A handful of standalone full messages with no reason suffix (automation rating bounds, the
 *      OFFER/EVENT-details-required post-generate checks).
 *
 * `mapGmbServiceValidationMessage` below is the ONLY place that reads these; everywhere else in this
 * file treats a message as opaque. An unrecognized prefix/reason combination — a message this table
 * doesn't know about — NEVER falls through to the raw string: it gets the same generic copy `422` uses
 * when there are no error entries at all, so a backend wording change can only ever make copy blander,
 * never leak an internal token.
 *
 * A FastAPI-level 422 entry (has `field`, e.g. a Business Context length violation — contract's own
 * Pydantic message, "String should have at most 255 characters") is NOT touched here: it is already
 * plain English, already field-specific, and this function is never called for it — see `gmbErrorMessage`.
 */
const AI_OUTPUT_MIN = { reply: 5, post: 10 } as const;

type ReasonCopy = Partial<Record<"empty" | "too_short" | "too_long" | "control_chars", string>>;

const REPLY_TEXT_REASONS: ReasonCopy = {
  empty: "Write a reply before saving.",
  too_short: `Write at least ${AI_OUTPUT_MIN.reply} characters.`,
  too_long: "Reply is too long.",
  control_chars: "Reply contains unsupported control characters.",
};
const POST_BODY_REASONS: ReasonCopy = {
  empty: "Write some post text before saving.",
  too_short: `Write at least ${AI_OUTPUT_MIN.post} characters.`,
  too_long: "Post text is too long.",
  control_chars: "Post text contains unsupported control characters.",
};
/** `validate_edited_optional_field` (post title / CTA text): no `empty`/`too_short` — an empty optional
 * field is always fine, only a NON-empty one is checked. */
const POST_TITLE_REASONS: ReasonCopy = {
  too_long: "Title is too long.",
  control_chars: "Title contains unsupported control characters.",
};
const POST_CTA_TEXT_REASONS: ReasonCopy = {
  too_long: "Button text is too long.",
  control_chars: "Button text contains unsupported control characters.",
};
/** `validate_structured_cta` — phrasing reused verbatim from `src/lib/gmbPost.ts`'s own client-side
 * `validateCtaUrl` copy where the rule is the same, so an owner never sees two different wordings for
 * the identical rule depending on whether the client or the server caught it. */
const STRUCTURED_CTA_REASONS: Record<string, string> = {
  url_without_action_type: "Choose a button type before adding a link.",
  invalid_action_type: "That button type isn't supported.",
  url_required_for_action_type: "Enter the link this button should open.",
  url_must_be_absent_for_call: "A Call button can't have a link — remove it and try again.",
  invalid_url_scheme: "The link must start with http:// or https://.",
  url_too_long: "The link is too long.",
  control_chars: "The link can't contain control characters.",
};

/** Exact `"<prefix> ("` text each `raise ValidationException(f"...")` call site uses, mapped to its
 * reason-copy table — checked as a literal prefix, not a regex, so a coincidental parenthesis elsewhere
 * in a future message can never be misread as one of these. */
const REASON_PREFIXES: ReadonlyArray<readonly [string, Record<string, string>]> = [
  ["Invalid reply text (", REPLY_TEXT_REASONS],
  ["Cannot approve an invalid reply (", REPLY_TEXT_REASONS],
  ["Invalid post body (", POST_BODY_REASONS],
  // "Cannot approve an invalid structured CTA (" must be checked before this shorter, otherwise-matching
  // prefix — order matters here, unlike the reason tables above.
  ["Cannot approve an invalid structured CTA (", STRUCTURED_CTA_REASONS],
  ["Cannot approve an invalid post (", POST_BODY_REASONS],
  ["Invalid post title (", POST_TITLE_REASONS],
  ["Invalid CTA text (", POST_CTA_TEXT_REASONS],
  ["Invalid structured CTA (", STRUCTURED_CTA_REASONS],
];

/** The handful of service-level messages with no trailing "(reason)" at all. */
const STANDALONE_MESSAGES: Record<string, string> = {
  "auto_reply_min_rating/auto_reply_max_rating must be between 1 and 5": "Ratings must be between 1 and 5.",
  "auto_reply_min_rating must be <= auto_reply_max_rating": "The minimum rating can't be higher than the maximum rating.",
  "offer_details is required when post_type is OFFER": "Describe the offer so the AI has something to work with.",
  "event_details is required when post_type is EVENT": "Describe the event so the AI has something to work with.",
  // GMB-10H-3: `gmb_post_schedule_service.py`'s STATIC validation messages only — the lead-time/horizon
  // pair is deterministic under this deployment's own default settings
  // (`GMB_POST_SCHEDULE_MIN_LEAD_SECONDS=300`, `GMB_POST_SCHEDULE_MAX_WINDOW_DAYS=30`), so matching the
  // exact deployed string is safe, not a guess. The DYNAMIC ones (a DST-gap rejection embedding the
  // typed local time, or a location/image-expiry rejection embedding a computed cutoff timestamp) are
  // deliberately left OUT — matching them would mean parsing/reconstructing backend-computed values
  // client-side, which this file's own docstring already rules out; they fall through to the generic
  // 422 copy instead, exactly like any other message this table doesn't recognise.
  "time_zone is required: no default timezone is set for this location": "Choose a timezone — this location doesn't have a default one set yet.",
  "Only Update posts can be scheduled": "This type of post can't be scheduled.",
  "This post's image cannot currently be published, so it cannot be scheduled with it": "This post's image can't currently be published, so it can't be scheduled with it.",
  "The scheduled time must be at least 5 minutes in the future": "The scheduled time must be at least 5 minutes in the future.",
  "The scheduled time is too far ahead; the maximum is 30 days": "The scheduled time is too far ahead — the maximum is 30 days.",
  // GMB-10H-4: `gmb_post_series_service.py`/`series_recurrence.py::validate_pattern`'s STATIC messages
  // only, same "deterministic under this deployment's own default settings" rule as the 10H-3 entries
  // above (`DAY_INTERVAL_MAX=30`, `WEEK_INTERVAL_MAX=4`, `MAX_OCCURRENCES=366`). The series form's own
  // client-side validation already keeps an owner from reaching most of these through the UI — they
  // remain here as the correct, safe copy for the round trip that still validates regardless.
  "topic is required when topic_mode is MANUAL": "Enter a topic, or switch to automatic topics.",
  "topic is only allowed when topic_mode is MANUAL (AUTO rotates services)": "Automatic topics can't have a fixed topic — switch to Manual to set one.",
  "weekdays are only allowed for WEEK recurrence": "Days of the week only apply to weekly recurrence.",
  "interval must be between 1 and 30 days": "Enter a whole number between 1 and 30 days.",
  "interval must be between 1 and 4 weeks": "Enter a whole number between 1 and 4 weeks.",
  "at least one weekday is required for WEEK recurrence": "Choose at least one day of the week.",
  "weekdays must be drawn from MON..SUN": "Choose valid days of the week.",
  "frequency_unit must be DAY or WEEK": "Choose a valid recurrence unit.",
  "end_date and max_occurrences are mutually exclusive": "Choose either an end date or a number of posts, not both.",
  "max_occurrences must be between 1 and 366": "Enter a whole number between 1 and 366.",
  "end_date must not be before start_date": "The end date can't be before the start date.",
  "start_date must be today or a future date in the series timezone": "The start date must be today or later.",
};

const GENERIC_VALIDATION_MESSAGE = "Some details weren't accepted. Please review and try again.";

/** GMB-12G-1/12G-4: owner-facing copy for a manual topic the AI judged unrelated to the business. Encourages a
 * related topic without implying only listed services are allowed (educational, seasonal and advice topics
 * connected to the business are fine) or that the judgement is infallible. */
export const TOPIC_UNRELATED_MESSAGE =
  "This topic doesn't appear to relate to this business. Try a topic connected to your services, customers, seasonal advice, or business expertise.";

/** Owner-facing copy per structured GMB block code (`errors[].block_reason`). Only codes listed here get
 * dedicated copy; any other code falls through to the existing message handling. */
const BLOCK_REASON_MESSAGES: Record<string, string> = {
  TOPIC_UNRELATED: TOPIC_UNRELATED_MESSAGE,
};

/** The structured pre-generation block code on a GMB 422 (`errors[].block_reason`, GMB-11F/12G-1), or
 * `null`. The ONE place that reads it — never match on message text when this exists. */
export function gmbBlockReason(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.status !== 422) return null;
  for (const detail of error.errors) {
    if (typeof detail?.block_reason === "string" && detail.block_reason) return detail.block_reason;
  }
  return null;
}

/** Maps a service-level `ValidationException` message to owner-facing copy — see this file's own
 * header comment. Exported for direct table-driven testing; `gmbErrorMessage` is the only real caller. */
export function mapGmbServiceValidationMessage(raw: string): string {
  const standalone = STANDALONE_MESSAGES[raw];
  if (standalone) return standalone;

  for (const [prefix, reasons] of REASON_PREFIXES) {
    if (raw.startsWith(prefix) && raw.endsWith(")")) {
      const reason = raw.slice(prefix.length, -1);
      const copy = reasons[reason];
      if (copy) return copy;
    }
  }
  return GENERIC_VALIDATION_MESSAGE;
}

/**
 * Owner-facing copy for a failed `/gmb/*` call (contract §16 "Loading / empty / error UX
 * contract" + §3 "Forbidden responses"). Never renders a raw provider/Google payload.
 *
 * Ownership is server-enforced via a plain 404 for every GMB resource — gmb-service does not use
 * 403 for cross-user access (a location/review/reply/post belonging to someone else is
 * indistinguishable from one that doesn't exist). Deliberately no "you don't have permission" copy
 * exists anywhere in this file — do not add one.
 *
 * State-machine-specific interpretation (reply CONFLICT, post PUBLISH_UNKNOWN, etc.) is NOT done
 * here: per contract §16, the frontend must re-GET the resource after a failed publish and branch
 * on the returned `workflow_status`, not on the error message text. That logic belongs in the
 * reply/post workflow hooks added in later checkpoints, not in this generic mapper.
 */
export function gmbErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "Something went wrong. Please check your connection and try again.";
  }
  switch (error.status) {
    case 0:
      return "You appear to be offline. Please try again.";
    case 404:
      return "We couldn't find that. It may have been removed, or it belongs to a different account.";
    case 409:
      return error.message || "This can't be done right now — the request conflicts with the current state.";
    case 422: {
      const block = gmbBlockReason(error);
      if (block && block in BLOCK_REASON_MESSAGES) return BLOCK_REASON_MESSAGES[block];
      const detail = error.errors[0];
      if (!detail) return GENERIC_VALIDATION_MESSAGE;
      // FastAPI-level (has `field`, contract §6): already field-specific, readable Pydantic prose —
      // left exactly as before. Only a service-level entry (no `field`) goes through the reason mapper.
      return detail.field ? detail.message : mapGmbServiceValidationMessage(detail.message);
    }
    case 429:
      // No `Retry-After` is ever sent (contract §17) — never compute a retry delay from the
      // response. A caller may show a fixed client-side cooldown, but must never auto-resend.
      return "Too many requests — please wait a moment and try again.";
    case 502:
    case 503:
    case 504:
      // GMB-RECOVERY-1: a bare 5xx is usually Sendlo's own gateway/backend (e.g. a restart), not Google.
      // Known Google-specific failures carry a structured reason and keep their own copy
      // (`LIVE_ACTION_REASON_MESSAGES`, the OAuth callback's `reason`).
      return "Sendlo is temporarily unavailable. Please try again shortly.";
    default:
      if (error.status >= 500) return "The server had a problem. Please try again.";
      return getDisplayMessage(error);
  }
}

/** GMB-12H-1: the stable `errors[].reason` of a live-post action error (`google-update` / unpublish). */
export function gmbLiveActionReason(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  for (const detail of error.errors) {
    if (typeof detail?.reason === "string" && detail.reason) return detail.reason;
  }
  return null;
}

/** Owner-facing copy per live-post action reason. A reason not listed falls back to `gmbErrorMessage`. */
export const LIVE_ACTION_REASON_MESSAGES: Record<string, string> = {
  // GMB-12I-1: "Check Google" / "Mark as not published" (PUBLISH_UNKNOWN only).
  TOO_EARLY: "Google may still be processing this post. Check again in a few minutes.",
  NO_PUBLISH_ATTEMPT_TIME: "This post can't be checked automatically. Look for it on your Google Business Profile.",
  NOT_PUBLISH_UNKNOWN: "This post's state has changed. Reload it to see where it stands.",
  NO_RECENT_NOT_FOUND: "Check Google again first — this needs a recent check that found no matching post.",
  CONFIRMATION_REQUIRED: "Confirm that the post isn't on Google before continuing.",
  LIST_INCOMPLETE: "Google returned more posts than Sendlo checks at once, so nothing was concluded. Check your Google Business Profile.",
  STATE_CHANGED: "This post changed while Google was being checked. Reload it and try again.",
  NOT_PUBLISHED: "Only a post that is currently published on Google can be changed there. Reload it to see its current state.",
  GOOGLE_LINK_UNAVAILABLE:
    "Sendlo can no longer reach this post on Google (the link is kept for 30 days after publishing). Manage it directly on Google Business Profile.",
  UNSUPPORTED_POST_TYPE: "Only Update posts can be changed on Google.",
  LOCATION_UNAVAILABLE: "This post's location is no longer available.",
  ACCOUNT_DISCONNECTED: "Your Google account is disconnected. Reconnect it, then try again.",
  GOOGLE_POST_NOT_FOUND:
    "This post no longer exists on Google. Use “Unpublish from Google” to record that it's gone.",
  GOOGLE_AUTH_FAILED: "Google rejected your account's authorization. Reconnect your Google account and try again.",
  GOOGLE_PERMISSION_DENIED: "Google didn't allow this change to the post.",
  GOOGLE_RATE_LIMITED: "Google is limiting requests right now. Please try again in a few minutes.",
  GOOGLE_REJECTED: "Google rejected this change. Check the post text and button, then try again.",
  GOOGLE_RESPONSE_MISMATCH: "Google didn't confirm the change. Nothing was changed in Sendlo — it's safe to try again.",
  GOOGLE_UNAVAILABLE: "Google couldn't be reached or didn't confirm the change. Nothing was changed in Sendlo — it's safe to try again.",
};

export function gmbLiveActionMessage(error: unknown): string {
  const reason = gmbLiveActionReason(error);
  if (reason && Object.prototype.hasOwnProperty.call(LIVE_ACTION_REASON_MESSAGES, reason)) {
    return LIVE_ACTION_REASON_MESSAGES[reason];
  }
  return gmbErrorMessage(error);
}

/** True when this error should be shown as a "not found" state rather than a banner. Per contract
 * §3, this also covers "belongs to another user" — never build a separate permission-denied
 * branch keyed off a GMB error. */
export function isGmbNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

/** The `X-Request-ID` for support, when present. */
export function gmbRequestId(error: unknown): string | null {
  return error instanceof ApiError ? error.requestId : null;
}
