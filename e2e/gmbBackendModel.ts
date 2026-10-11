/**
 * BACKEND-BEHAVIOUR MODEL of `gmb-service` — TEST INFRASTRUCTURE ONLY, no Playwright, no React, no network.
 *
 *   real backend semantics  →  this model  →  Playwright adapter (gmbOwnerMock.ts)  →  E2E frontend
 *
 * Source of truth: the gmb-service CODE at backend commit cb7f72993b5d29f6b0a0aa16c6d330b67dd8e9f2
 * ("gmb - harden business context contract"; parent 21406ed). Where docs/GMB_FRONTEND_INTEGRATION.md and the code
 * disagree, the code wins and the doc is treated as a known discrepancy (see gmbContractNotes.md's list in the H2
 * report). Nothing here was captured from a running backend: every rule is derived from reading the code.
 *
 * Two things are kept strictly APART:
 *
 *  1. BACKEND BEHAVIOUR — what the real service would answer to a request (`respond`). It never bends to make a
 *     frontend pass: a missing post-PUT key clears the field because the real schema defaults it to null; a body
 *     sent to publish is silently ignored because FastAPI ignores it.
 *  2. FRONTEND CONTRACT ASSERTIONS — what the frontend is NOT ALLOWED to do even though the backend would tolerate
 *     it (`assessRequest`). They are RECORDED in `violations` and never change the response; a test fails when any
 *     were recorded.
 *
 * This file must stay importable from vitest, so it may only `import type` from anything framework-specific.
 */

import type { GmbAudit, GmbAuditAction, GmbAuditHistoryItem, GmbAuditSchedule } from "../src/types/gmb";

export const BACKEND_COMMIT = "cb7f72993b5d29f6b0a0aa16c6d330b67dd8e9f2";
/** GMB-I1-PHASE-2 ("gmb - harden review sync pending"): the review-sync-specific behavior below
 * (`queueSync`'s eligibility gate + queue-time PENDING, `markQueued`) represents THIS later commit —
 * everything else in this model is still accurate to `BACKEND_COMMIT` above (confirmed by the
 * GMB-HARDEN-2A/2C delta audits: no other GMB-relevant backend change landed between the two). */
export const SYNC_CONTRACT_COMMIT = "025804834038a858c702a1fe58d37e616e276d02";
/** GMB-9I: the reply-provenance (`origin`/`approved_by`/`published_text`, GMB-9C) and hold-reason /
 * consent-version / list-summary fields (GMB-9H) below represent the CURRENT backend contract as of
 * this frontend phase, layered on top of the same `BACKEND_COMMIT` baseline above — no other GMB-
 * relevant backend behavior changed between GMB-9C/9D/9F/9H and this model's original pin. */
/** GMB-9H/9I: the mock's own copy of `gmb-service/app/schemas/automation_consent.py
 * ::CONSENT_TEXT_VERSION` — this is TEST INFRASTRUCTURE asserting against a real, fixed, pinned
 * backend value (not a frontend production constant; the frontend itself must never hold one of
 * these — see `src/lib/gmbConsent.ts`'s own header). Used both to answer `current_consent_text_version`
 * and to validate an incoming grant, exactly like the real `GmbReplyConsentService.grant`. */
export const CONSENT_TEXT_VERSION = "gmb-reply-automation-consent-2026-09-21-v1";
/** GMB-I3-PHASE-1/2: `approvePost`/`approveReply`'s `APPROVABLE_WORKFLOW_STATES` gate (both handlers,
 * below) represents these two later backend commits — layered on top of the same `BACKEND_COMMIT`
 * baseline above, no other GMB-relevant backend behavior changed between GMB-9H/9I and either of them
 * (confirmed by the GMB-I3-PHASE-4A delta audit). */
export const I3_POST_APPROVE_STATE_COMMIT = "b540f1190d13f3ca9482f9c4c994ea9cbdba7310"; // "gmb - enforce post approve state"
export const I3_REPLY_APPROVE_STATE_COMMIT = "cbf75bb8ba7a915578df326416f5d78f745c18e9"; // "gmb - enforce reply approve state"
/** GMB-10H-1: the additive GMB-10D (AI thumbnail)/10E (media publication)/10F (one-time scheduling)/10G
 * (recurring series) contract below — `image_status`/`image_url`/`google_media_status` on posts, the
 * `schedules`/`series`/`occurrences` families, and business-context `time_zone`/`has_logo` — represents
 * this later backend commit, layered on top of the same `BACKEND_COMMIT` baseline above (no other
 * GMB-relevant backend behavior changed between GMB-9I/I3 and this one). This is the ONE place the
 * frontend pins that commit hash — `src/api/gmb.ts`'s own header deliberately no longer repeats it as a
 * second, driftable literal (GMB-10H audit §C/§19 found the two had already disagreed). */
export const POST_SCHEDULING_SERIES_COMMIT = "af091703c532cdc25869536d86a103efe36e4c32"; // "gmb services - 10G + FIX-1"
export const NOW = "2026-09-20T09:00:00+00:00";
/** When a finished sync reschedules the location (`now + interval + jitter`). */
export const NEXT_SYNC = "2026-09-20T09:35:00+00:00";
export const FINISHED_AT = "2026-09-20T10:00:00+00:00";
export const REQUEST_ID = "req-model";

/* ------------------------------------------------------------------------------------- envelopes */

export interface Metadata {
  request_id: string | null;
  page: number | null;
  page_size: number | null;
  total: number | null;
}
export interface Envelope {
  success: boolean;
  message: string;
  data: unknown;
  errors: Array<Record<string, unknown>>;
  metadata: Metadata | null;
}
export interface ModelResponse {
  status: number;
  /** `null` for the bodyless 302 of the OAuth callback. */
  body: Envelope | null;
  headers?: Record<string, string>;
}
export interface ModelRequest {
  method: string;
  /** Path after `/api/v1`, e.g. `/gmb/accounts`. */
  path: string;
  /** Query string including the leading `?`, or "". */
  search?: string;
  rawBody?: string;
  authorization?: string;
  /** `scheme://host` the browser addressed. Only the Playwright adapter fills it in. */
  origin?: string;
}

/** `sendlo_shared.responses.success_response`: metadata is null unless a route passes one. */
export function success(data: unknown, message = "Success", metadata: Metadata | null = null): Envelope {
  return { success: true, message, data, errors: [], metadata };
}
function paged(data: unknown, page: number, pageSize: number, total: number): Envelope {
  return success(data, "Success", { request_id: null, page, page_size: pageSize, total });
}
const errMeta = (): Metadata => ({ request_id: REQUEST_ID, page: null, page_size: null, total: null });
/** `handle_app_exception`: `errors: [{code, message}]`, request id in metadata. */
function appError(status: number, code: string, message: string): ModelResponse {
  return { status, body: { success: false, message, data: null, errors: [{ code, message }], metadata: errMeta() } };
}
export const notFound = (message: string) => appError(404, "NOT_FOUND", message);
export const conflict = (message: string) => appError(409, "CONFLICT", message);
/** Service-level 422: `ValidationException`. */
export const serviceInvalid = (message: string) => appError(422, "VALIDATION_ERROR", message);
export const externalFailure = (message: string) => appError(502, "EXTERNAL_SERVICE_ERROR", message);
export const unauthorized = (message: string) => appError(401, "UNAUTHORIZED", message);
/** `build_rate_limit_dependency`: a fixed message, no `Retry-After` header. */
export const rateLimited = (limit: number, windowSeconds: number) =>
  appError(429, "RATE_LIMITED", `Too many requests. Limit is ${limit} per ${windowSeconds}s.`);
/** The attempt cap is a `RateLimitException` raised by the service, not by the rate limiter. */
export const attemptCap = () => appError(429, "RATE_LIMITED", "You have reached the maximum number of generation attempts for this review");
/** `handle_unhandled_exception`: no errors, and the request id is usually not there. */
export const unhandled500 = (): ModelResponse => ({
  status: 500,
  body: { success: false, message: "An unexpected error occurred", data: null, errors: [], metadata: null },
});
/** `handle_http_exception` for an unknown route / method. */
const starletteError = (status: number, message: string): ModelResponse => ({
  status,
  body: { success: false, message, data: null, errors: [], metadata: errMeta() },
});

export interface FastApiError {
  field: string;
  message: string;
  type: string;
}
/** `handle_validation_error`: 422, message "Validation failed", `errors: [{field, message, type}]`. */
export function fastApi422(errors: FastApiError[]): ModelResponse {
  return { status: 422, body: { success: false, message: "Validation failed", data: null, errors: errors as unknown as Array<Record<string, unknown>>, metadata: errMeta() } };
}

/* ------------------------------------------------------------------ FastAPI / Pydantic v2 validation */

type FieldKind =
  | { kind: "str"; maxLength?: number; minLength?: number }
  | { kind: "int" }
  | { kind: "enum"; values: string[] }
  | { kind: "list_str"; itemMax?: number }
  // GMB-10G: a structural passthrough for a nested object this layer doesn't shape-check (e.g.
  // `template`/`SeriesTemplate(Patch)`) — the real service-level validation for its contents (topic
  // required for MANUAL, structured-CTA rules, …) is modelled in the handler instead, same
  // structural/service-level split this schema table already draws for every other nested rule.
  | { kind: "any" };
export type FieldSpec = FieldKind & { nullable?: boolean; required?: boolean };
export interface BodySchema {
  fields: Record<string, FieldSpec>;
  /** `extra="forbid"` → 422 extra_forbidden; otherwise the key is silently ignored. */
  extra: "forbid" | "ignore";
}

const enumMessage = (values: string[]) =>
  `Input should be ${values.length === 1 ? `'${values[0]}'` : `${values.slice(0, -1).map((v) => `'${v}'`).join(", ")} or '${values[values.length - 1]}'`}`;
const chars = (s: string) => [...s].length; // Python `len`: code points

function checkField(name: string, spec: FieldSpec, value: unknown, out: FastApiError[]) {
  const field = `body.${name}`;
  if (value === null) {
    if (!spec.nullable) {
      out.push(
        spec.kind === "enum"
          ? { field, message: enumMessage(spec.values), type: "enum" }
          : spec.kind === "int"
            ? { field, message: "Input should be a valid integer", type: "int_type" }
            : spec.kind === "list_str"
              ? { field, message: "Input should be a valid list", type: "list_type" }
              : { field, message: "Input should be a valid string", type: "string_type" },
      );
    }
    return;
  }
  switch (spec.kind) {
    case "str": {
      if (typeof value !== "string") return void out.push({ field, message: "Input should be a valid string", type: "string_type" });
      if (spec.minLength !== undefined && chars(value) < spec.minLength)
        out.push({ field, message: `String should have at least ${spec.minLength} character${spec.minLength === 1 ? "" : "s"}`, type: "string_too_short" });
      if (spec.maxLength !== undefined && chars(value) > spec.maxLength)
        out.push({ field, message: `String should have at most ${spec.maxLength} characters`, type: "string_too_long" });
      return;
    }
    case "enum": {
      if (typeof value !== "string" || !spec.values.includes(value)) out.push({ field, message: enumMessage(spec.values), type: "enum" });
      return;
    }
    case "int": {
      if (typeof value === "number") {
        if (!Number.isInteger(value)) out.push({ field, message: "Input should be a valid integer, got a number with a fractional part", type: "int_from_float" });
      } else if (typeof value === "string") {
        if (!/^\s*[+-]?\d+\s*$/.test(value)) out.push({ field, message: "Input should be a valid integer, unable to parse string as an integer", type: "int_parsing" });
      } else out.push({ field, message: "Input should be a valid integer", type: "int_type" });
      return;
    }
    case "list_str": {
      if (!Array.isArray(value)) return void out.push({ field, message: "Input should be a valid list", type: "list_type" });
      value.forEach((item, i) => {
        if (typeof item !== "string") return void out.push({ field: `${field}.${i}`, message: "Input should be a valid string", type: "string_type" });
        if (spec.itemMax !== undefined && chars(item) > spec.itemMax)
          out.push({ field: `${field}.${i}`, message: `String should have at most ${spec.itemMax} characters`, type: "string_too_long" });
      });
      return;
    }
    case "any":
      return;
  }
}

/** What FastAPI would reject BEFORE any service code runs. `null` = the body is acceptable. */
export function validateBody(schema: BodySchema, raw: string, bodyRequired: boolean): { errors: FastApiError[]; body: Record<string, unknown> } {
  if (raw.trim() === "") {
    return { errors: bodyRequired ? [{ field: "body", message: "Field required", type: "missing" }] : [], body: {} };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { errors: [{ field: "body.0", message: "JSON decode error", type: "json_invalid" }], body: {} };
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { errors: [{ field: "body", message: "Input should be a valid dictionary or object to extract fields from", type: "model_attributes_type" }], body: {} };
  }
  const body = parsed as Record<string, unknown>;
  const errors: FastApiError[] = [];
  for (const [name, spec] of Object.entries(schema.fields)) {
    if (!(name in body)) {
      if (spec.required) errors.push({ field: `body.${name}`, message: "Field required", type: "missing" });
      continue;
    }
    checkField(name, spec, body[name], errors);
  }
  if (schema.extra === "forbid") {
    for (const key of Object.keys(body)) if (!(key in schema.fields)) errors.push({ field: `body.${key}`, message: "Extra inputs are not permitted", type: "extra_forbidden" });
  }
  return { errors, body };
}

/* ---------------------------------------------------------------- the backend's own text validators */

/** `ord(c) < 9 or (13 < ord(c) < 32)` — TAB, LF, VT, FF, CR, DEL and the C1 range are all ALLOWED. */
export function hasBackendControlChars(text: string): boolean {
  for (const ch of text) {
    const c = ch.codePointAt(0) as number;
    if (c < 9 || (c > 13 && c < 32)) return true;
  }
  return false;
}
/**
 * The FRONTEND'S OWN (stricter) rule — `src/lib/gmbPost.ts`'s `CONTROL` regex, the full Unicode Cc set
 * (`\u0000-\u001f\u007f-\u009f`). Used only by `assessRequest` below: it is a FRONTEND CONTRACT assertion, never a
 * backend rule, so it must never be used inside `respond()`/the route handlers (see this file's own header).
 */
const FRONTEND_CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
export const hasFrontendControlChars = (text: string): boolean => FRONTEND_CONTROL.test(text);
type Shape = { ok: true } | { ok: false; reason: string };
/** `_validate_basic_shape` (reply: min 5, post body: min 10). Nothing is trimmed; lengths are code points. */
export function basicShape(text: string, min: number, max: number): Shape {
  if (!text) return { ok: false, reason: "empty" };
  if (chars(text) < min) return { ok: false, reason: "too_short" };
  if (chars(text) > max) return { ok: false, reason: "too_long" };
  if (hasBackendControlChars(text)) return { ok: false, reason: "control_chars" };
  return { ok: true };
}
/** `validate_edited_optional_field` (post title / CTA text). `None` is fine; "" is fine. */
export function optionalField(value: string | null, max: number): Shape {
  if (value === null) return { ok: true };
  if (chars(value) > max) return { ok: false, reason: "too_long" };
  if (hasBackendControlChars(value)) return { ok: false, reason: "control_chars" };
  return { ok: true };
}
/**
 * GMB-I3-PHASE-1/2: `approve()` (both posts and replies) is allowed ONLY from a fresh, unapproved draft
 * — GENERATED or EDITED — mirroring `_APPROVABLE_WORKFLOW_STATES` in `gmb_post_publishing_service.py`
 * / `gmb_reply_generation_service.py` exactly (see `I3_POST_APPROVE_STATE_COMMIT`/
 * `I3_REPLY_APPROVE_STATE_COMMIT` above). Shared by `approvePost`/`approveReply` below — a single
 * source of truth, not two independent copies of the same rule.
 */
const APPROVABLE_WORKFLOW_STATES = new Set(["GENERATED", "EDITED"]);
/** The generic "already past the draft stage" approve rejection — mirrors
 * `_APPROVE_ALREADY_PAST_DRAFT_MESSAGE` in `gmb_post_publishing_service.py`. Deliberately NOT the
 * publish-specific "must be approved before it can be published" message — reusing that one for a
 * REJECTED APPROVE call would be actively misleading (the post may already have been approved, or even
 * published, at least once). */
const POST_APPROVE_ALREADY_PAST_DRAFT_MESSAGE = "This post has already been approved. Edit it to approve a new version.";
/** Mirrors `_PUBLISH_UNKNOWN_MESSAGE` in `gmb_post_publishing_service.py` — the SAME wording used for
 * both a rejected publish (see `publishPost`) and a rejected approve from `PUBLISH_UNKNOWN`, a single
 * source of truth on the real backend too, reused here rather than duplicated. */
const POST_PUBLISH_UNKNOWN_MESSAGE =
  "This post's previous publish outcome could not be confirmed and requires manual verification (check Google Business Profile directly) before it can be edited and republished — it cannot be retried automatically";
/** Mirrors `_APPROVE_ALREADY_PAST_DRAFT_MESSAGE` in `gmb_reply_generation_service.py`. */
const REPLY_APPROVE_ALREADY_PAST_DRAFT_MESSAGE = "This reply has already been approved. Edit it to approve a new version.";
/** Mirrors `_REPLY_CONFLICT_MESSAGE` in `gmb_reply_generation_service.py` — the SAME wording
 * `_mark_conflict` already uses for a rejected publish (see `publishReply`), reused verbatim for a
 * rejected approve from `CONFLICT` too. There is no `PUBLISH_UNKNOWN` for replies — never invented
 * here; `CONFLICT` is the only distinct-message state on this side. */
const REPLY_CONFLICT_MESSAGE = "Google already has a different reply for this review. Edit and re-approve to publish a new one.";

const CTA_URL_REQUIRED: Record<string, boolean> = { BOOK: true, ORDER: true, SHOP: true, LEARN_MORE: true, SIGN_UP: true, CALL: false };
export const CTA_TYPES = Object.keys(CTA_URL_REQUIRED);
/** `validate_structured_cta` — the URL rule is a scheme PREFIX check only. */
export function structuredCta(type: string | null, url: string | null): Shape {
  if (type === null) return url !== null ? { ok: false, reason: "url_without_action_type" } : { ok: true };
  if (!(type in CTA_URL_REQUIRED)) return { ok: false, reason: "invalid_action_type" };
  const required = CTA_URL_REQUIRED[type];
  if (required && !url) return { ok: false, reason: "url_required_for_action_type" };
  if (!required && url !== null) return { ok: false, reason: "url_must_be_absent_for_call" };
  if (url !== null) {
    if (!(url.startsWith("http://") || url.startsWith("https://"))) return { ok: false, reason: "invalid_url_scheme" };
    if (chars(url) > 2048) return { ok: false, reason: "url_too_long" };
    if (hasBackendControlChars(url)) return { ok: false, reason: "control_chars" };
  }
  return { ok: true };
}

/* ------------------------------------------------------------------------------- request schemas */

const short255 = (nullable = true): FieldSpec => ({ kind: "str", maxLength: 255, nullable });
const list255: FieldSpec = { kind: "list_str", itemMax: 255, nullable: true };
export const SCHEMAS = {
  connect: { extra: "forbid", fields: { platform: { kind: "enum", values: ["web", "ios", "android"] } } } as BodySchema,
  // cb7f729: length limits enforced at request validation; `language: null` is ACCEPTED (and resets to "en").
  context: {
    extra: "forbid",
    fields: {
      business_name: short255(),
      category: short255(),
      description: { kind: "str", nullable: true },
      brand_tone: short255(),
      language: { kind: "str", maxLength: 16, nullable: true },
      brand_instructions: { kind: "str", nullable: true },
      forbidden_topics: list255,
      preferred_phrases: list255,
      sign_off: short255(),
      escalation_contact: short255(),
      // GMB-10F: IANA shape only here (structural layer) — the real IANA-validity check is a
      // `@field_validator` (service/Pydantic-level 422), modelled by `putContext`'s own
      // `looksLikeIanaZone` check below, same split the rest of this schema table already draws.
      time_zone: { kind: "str", maxLength: 64, nullable: true },
    },
  } as BodySchema,
  automation: {
    extra: "forbid",
    fields: {
      status: { kind: "enum", values: ["AUTOMATION_ENABLED", "AUTOMATION_DISABLED"] },
      auto_reply_min_rating: { kind: "int" },
      auto_reply_max_rating: { kind: "int" },
    },
  } as BodySchema,
  // GMB-9D: deliberately has NO `reply_mode` field — same `extra: "forbid"` mechanism as
  // `automation` above is what makes "AUTO_4_5 is unreachable through the generic PUT" hold.
  automationConsent: {
    extra: "forbid",
    fields: { consent_text_version: { kind: "str", minLength: 1, required: true } },
  } as BodySchema,
  // `GmbReplyEditRequest` has no `extra` setting → unknown keys are IGNORED.
  replyEdit: { extra: "ignore", fields: { reply_text: { kind: "str", minLength: 1, required: true } } } as BodySchema,
  postGenerate: {
    extra: "forbid",
    fields: {
      post_type: { kind: "enum", values: ["UPDATE", "OFFER", "EVENT"], required: true },
      topic: { kind: "str", nullable: true },
      details: { kind: "str", nullable: true },
      cta_text: { kind: "str", nullable: true },
      offer_details: { kind: "str", nullable: true },
      event_details: { kind: "str", nullable: true },
    },
  } as BodySchema,
  // Every editable field except `body` DEFAULTS to null, so an omitted key is accepted and clears the value.
  postEdit: {
    extra: "forbid",
    fields: {
      title: { kind: "str", nullable: true },
      body: { kind: "str", minLength: 1, required: true },
      cta_text: { kind: "str", nullable: true },
      cta_action_type: { kind: "enum", values: CTA_TYPES, nullable: true },
      cta_url: { kind: "str", maxLength: 2048, nullable: true },
    },
  } as BodySchema,
  // GMB-10F: `scheduled_for_local` pattern-checked separately (see `LOCAL_TIME_PATTERN_RE` below) since
  // this schema's own `checkField` has no "regex" field kind; `time_zone` length-only here too (the
  // real IANA-name validity check is a service-level 422, modelled by `validateIanaZone` below, not this
  // structural layer — same split `checkField`/`validateBody` already draws for every other field).
  scheduleCreate: {
    extra: "forbid",
    fields: { scheduled_for_local: { kind: "str", required: true }, time_zone: { kind: "str", maxLength: 64, nullable: true } },
  } as BodySchema,
  scheduleReschedule: {
    extra: "forbid",
    fields: {
      scheduled_for_local: { kind: "str", required: true },
      time_zone: { kind: "str", maxLength: 64, nullable: true },
      version: { kind: "int", required: true },
    },
  } as BodySchema,
  // GMB-10G: `weekdays`/`template` are structurally out of `checkField`'s vocabulary (no "list of enum"
  // or "nested object" field kind) — both are accepted here and validated by the handler instead,
  // mirroring the same structural/service-level split the rest of this file already uses throughout.
  seriesCreate: {
    extra: "forbid",
    fields: {
      frequency_unit: { kind: "enum", values: ["DAY", "WEEK"], required: true },
      interval: { kind: "int", required: true },
      weekdays: { kind: "list_str" },
      local_time: { kind: "str", required: true },
      time_zone: { kind: "str", maxLength: 64, nullable: true },
      start_date: { kind: "str", required: true },
      end_date: { kind: "str", nullable: true },
      max_occurrences: { kind: "int", nullable: true },
      template: { kind: "any", nullable: true },
    },
  } as BodySchema,
  // GMB-AUDIT-5
  actionStatus: {
    extra: "forbid",
    fields: {
      status: { kind: "enum", values: ["OPEN", "IN_PROGRESS", "COMPLETED", "DISMISSED"], required: true },
      dismiss_reason: { kind: "enum", values: ["NOT_APPLICABLE", "ALREADY_HANDLED", "NOT_A_PRIORITY"], nullable: true },
      expected_version: { kind: "int", nullable: true },
    },
  } as BodySchema,
  auditSchedule: {
    extra: "forbid",
    fields: {
      interval_weeks: { kind: "int", required: true },
      weekday: { kind: "enum", values: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"], required: true },
      local_time: { kind: "str", required: true },
      time_zone: { kind: "str", maxLength: 64, required: true },
      expected_version: { kind: "int", nullable: true },
    },
  } as BodySchema,
  seriesUpdate: {
    extra: "forbid",
    fields: {
      version: { kind: "int", required: true },
      frequency_unit: { kind: "enum", values: ["DAY", "WEEK"], nullable: true },
      interval: { kind: "int", nullable: true },
      weekdays: { kind: "list_str" },
      local_time: { kind: "str", nullable: true },
      time_zone: { kind: "str", maxLength: 64, nullable: true },
      end_date: { kind: "str", nullable: true },
      max_occurrences: { kind: "int", nullable: true },
      template: { kind: "any", nullable: true },
    },
  } as BodySchema,
};

/** GMB-10F/10G: `YYYY-MM-DDTHH:MM`, no offset, no trailing `Z` — mirrors
 * `app/services/schedule_time.py::LOCAL_TIME_PATTERN`. */
export const LOCAL_TIME_PATTERN_RE = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;
/** Mirrors `app/services/series_recurrence.py`'s `_LOCAL_TIME_RE` — `HH:MM`, 24-hour. */
export const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
/**
 * A deliberately SHALLOW structural stand-in for `app/services/schedule_time.py::validate_time_zone`
 * (which defers to Python's real IANA tz database) — this mock ships no tz database of its own, so it
 * only rejects the obviously-wrong shapes (empty, an offset like "+05:30", a bare abbreviation like
 * "IST") and accepts anything that LOOKS like a real zone name (`Area/City`, or the single-segment
 * zones `UTC`/`GMT`/`Etc/UTC`-style entries real tz data also has). Good enough to prove the frontend
 * sends what the owner picked and handles a 422 — never a substitute for real IANA validation.
 */
export function looksLikeIanaZone(value: string): boolean {
  if (!value) return false;
  if (/^[+-]\d{2}:?\d{2}$/.test(value)) return false;
  return /^[A-Za-z][A-Za-z_+-]*(\/[A-Za-z0-9_+-]+)*$/.test(value);
}

/* -------------------------------------------------------------------------------------- data types */

export interface MockAccount {
  id: string;
  google_user_id: string;
  email: string | null;
  connected: boolean;
  token_expires_at: string | null;
  created_at: string;
}
export interface MockLocation {
  id: string;
  gmb_account_id: string;
  google_location_resource: string | null;
  display_name: string | null;
  address: string | null;
  is_verified: boolean | null;
  enabled: boolean;
  last_synced_at: string | null;
  created_at: string;
  phone_number: string | null;
  website_uri: string | null;
  primary_category_name: string | null;
  regular_hours: Record<string, unknown> | null;
  business_status: string | null;
  place_id: string | null;
  last_profile_synced_at: string | null;
  profile_sync_status: "PENDING" | "OK" | "FAILED" | "EXPIRED";
  profile_sync_error: string | null;
  review_sync_status: "PENDING" | "OK" | "PARTIAL" | "FAILED";
  last_review_sync_at: string | null;
  next_review_sync_at: string | null;
  last_review_sync_error: string | null;
}
/** GMB-9A: one photo/video the reviewer attached. */
export interface MockReviewMedia {
  type: "IMAGE" | "VIDEO";
  thumbnail_url: string;
  video_url: string | null;
  label: string | null;
}
export interface MockReview {
  id: string;
  gmb_location_id: string;
  google_review_id: string;
  reviewer_display_name: string | null;
  /** GMB-9A — null for an anonymous reviewer, and whenever Google supplied none. */
  reviewer_profile_photo_url: string | null;
  reviewer_anonymous: boolean | null;
  star_rating: number | null;
  comment: string | null;
  google_create_time: string;
  google_update_time: string;
  google_reply_comment: string | null;
  google_reply_state: string | null;
  google_review_reply_url: string | null;
  /** GMB-9A — always a list. */
  media: MockReviewMedia[];
  reply_state: string;
  last_synced_at: string;
}
export interface MockReply {
  attempt: number;
  reply_text: string | null;
  char_count: number | null;
  provider: string | null;
  model: string | null;
  created_at: string;
  workflow_status: string | null;
  edited_at: string | null;
  approved_text: string | null;
  approved_at: string | null;
  published_at: string | null;
  publish_error: string | null;
  /** GMB-9C — who/what created this attempt; every attempt this HTTP-only mock creates through the
   * normal generate/edit/approve/publish flow is "OWNER" (there is no automation worker reachable
   * from the frontend), so ONLY `seedReply` can produce an "AUTOMATION" one, for a test that needs to
   * represent a held automated attempt. */
  origin: string;
  /** GMB-9C — who/what approved the CURRENT text; `null` until `approveReply` sets it. */
  approved_by: string | null;
  /** GMB-9C — the exact text of this attempt's own last CONFIRMED successful publish, or `null`. */
  published_text: string | null;
  /** GMB-9H — why an AUTOMATION-origin attempt is held; `null` for every OWNER-origin reply (this
   * mock's own `editReply`/`approveReply`/`publishReply` never set or clear it, mirroring the real
   * backend: those owner actions never touch `hold_reason` either). */
  hold_reason: string | null;
}
export interface MockPost {
  id: string;
  gmb_location_id: string;
  post_type: "UPDATE" | "OFFER" | "EVENT";
  title: string | null;
  body: string | null;
  cta_text: string | null;
  provider: string | null;
  model: string | null;
  created_at: string;
  workflow_status: string | null;
  edited_title: string | null;
  edited_body: string | null;
  edited_cta_text: string | null;
  edited_at: string | null;
  approved_title: string | null;
  approved_body: string | null;
  approved_cta_text: string | null;
  approved_at: string | null;
  published_at: string | null;
  publish_error: string | null;
  edited_cta_action_type: string | null;
  edited_cta_url: string | null;
  approved_cta_action_type: string | null;
  approved_cta_url: string | null;
  /** GMB-10D — SKIPPED | PENDING | SUCCEEDED | FAILED | EXPIRED, or `null` ("no image ever considered"). */
  image_status: string | null;
  /** GMB-10D — INTERNAL: never serialised as-is (see `presentPost`'s own `image_url` computation, which
   * mirrors the real `GmbPostResponse.image_url` computed field exactly: only when SUCCEEDED). */
  image_object_key: string | null;
  /** GMB-10E — ATTACHED | UNCONFIRMED | TEXT_ONLY_NO_IMAGE | TEXT_ONLY_OBJECT_MISSING |
   * TEXT_ONLY_INELIGIBLE | TEXT_ONLY_MEDIA_REJECTED, or `null` until a publish outcome is recorded. */
  google_media_status: string | null;
}

/** GMB-10F: one one-time schedule row. `latestForPost` (below) is this mock's stand-in for the real
 * repository's "most recent, CANCELLED-excluded" query the route layer embeds on every post response. */
export interface MockSchedule {
  id: string;
  post_id: string;
  status: "SCHEDULED" | "PUBLISHING" | "PUBLISHED" | "FAILED" | "UNKNOWN" | "CANCELLED" | "MISSED";
  scheduled_for: string;
  time_zone: string;
  scheduled_for_local: string;
  version: number;
  created_at: string;
  cancelled_at: string | null;
  published_at: string | null;
  failure_reason: string | null;
  failure_message: string | null;
}

/** GMB-10G: one recurring series definition row. */
export interface MockSeriesTemplate {
  topic_mode: "AUTO" | "MANUAL";
  topic: string | null;
  details: string | null;
  cta_text: string | null;
  cta_action_type: string | null;
  cta_url: string | null;
}
export interface MockSeries {
  id: string;
  gmb_location_id: string;
  status: "ACTIVE" | "PAUSED" | "COMPLETED" | "CANCELLED";
  paused_reason: string | null;
  frequency_unit: "DAY" | "WEEK";
  interval: number;
  weekdays: string[];
  local_time: string;
  time_zone: string;
  start_date: string;
  end_date: string | null;
  max_occurrences: number | null;
  template: MockSeriesTemplate;
  version: number;
  pattern_version: number;
  consecutive_failures: number;
  consecutive_unapproved: number;
  created_at: string;
  updated_at: string;
  paused_at: string | null;
  cancelled_at: string | null;
  completed_at: string | null;
}

/** GMB-10G: one occurrence (one slot) of one series. */
export interface MockOccurrence {
  id: string;
  series_id: string;
  occurrence_date: string;
  scheduled_local: string;
  scheduled_for: string;
  time_zone: string;
  dst_adjusted: boolean;
  status:
    | "PENDING_GENERATION"
    | "GENERATING"
    | "AWAITING_APPROVAL"
    | "SCHEDULED"
    | "PUBLISHING"
    | "PUBLISHED"
    | "FAILED"
    | "UNKNOWN"
    | "GENERATION_FAILED"
    | "EXPIRED"
    | "SKIPPED"
    | "CANCELLED"
    | "MISSED";
  post_id: string | null;
  schedule_id: string | null;
  failure_reason: string | null;
  failure_message: string | null;
  created_at: string;
  updated_at: string;
}

/** What the next publish of a reply/post does. */
export type PublishOutcome = "success" | "fail" | "unknown" | "conflict" | "ratelimit";
export type CallbackOutcome = { gmb: "connected" } | { gmb: "failed"; reason: string };

export interface LoggedRequest {
  method: string;
  path: string;
  query: string;
  raw: string;
}

/* --------------------------------------------------------------------- frontend-contract violations */

export type ViolationKind =
  | "body_on_bodyless_endpoint"
  | "incomplete_post_put"
  | "incomplete_automation_put"
  | "empty_context_put"
  | "invalid_cta_combination"
  | "control_characters_sent"
  | "extra_keys_sent"
  | "oauth_callback_fetched"
  | "unknown_gmb_route"
  | "unmodelled_backend_behavior"
  | "wrong_api_host"
  | "request_escaped_the_mock";
export interface ContractViolation {
  kind: ViolationKind;
  method: string;
  path: string;
  detail: string;
}

/* ----------------------------------------------------------------------------------------- routes */

type BodyMode = "none" | "optional" | "required";
interface Ctx {
  m: string;
  p: string;
  params: string[];
  q: URLSearchParams;
  raw: string;
  body: Record<string, unknown>;
}
export interface RouteDef {
  /** The `gmb.*` function in src/api/gmb.ts that calls this route (or `oauthCallback` for the browser redirect). */
  id: string;
  method: string;
  re: RegExp;
  auth: boolean;
  body: BodyMode;
  schema?: BodySchema;
  /** `[limit, windowSeconds]` of the route's rate-limit dependency, if it has one. */
  limit?: [number, number];
  handler: (c: Ctx) => ModelResponse;
}

export interface GmbMockOptions {
  /** Start with no connected Google account (the connect empty state). */
  noAccounts?: boolean;
  /** Skip the default location set (tests then `addLocation` what they need). */
  noLocations?: boolean;
  /** `GMB_REPLY_AI_OUTPUT_MAX_CHARS` / `GMB_POST_AI_OUTPUT_MAX_CHARS` (server configuration; default 1500). */
  maxChars?: { reply?: number; post?: number };
  /** Validate path ids as UUIDs like `location_id: uuid.UUID` does. Off in E2E, whose fixtures use readable ids. */
  strictIds?: boolean;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID = "([^/]+)";

export class GmbBackendModel {
  accounts: MockAccount[] = [];
  locations: MockLocation[] = [];
  contexts: Record<string, Record<string, unknown>> = {};
  automations: Record<string, { gmb_location_id: string; status: string; auto_reply_min_rating: number; auto_reply_max_rating: number; reply_mode: string }> = {};
  /** GMB-9D: at most one entry per location — an unrevoked grant replaces itself in place here (the
   * real backend keeps every historical row; this mock only needs to answer the CURRENT one).
   * `revoked_by_user_id` (GMB-9H): `null` until revoked, then the same fixed "owner-1" id every
   * revoke in this mock uses (single-owner-per-location — see `revokeConsent`). */
  consents: Record<
    string,
    { granted_at: string; granted_by_user_id: string; effective_from: string; revoked_at: string | null; revoked_by_user_id: string | null; consent_text_version: string }
  > = {};
  reviews: MockReview[] = [];
  replies: Record<string, MockReply> = {};
  posts: MockPost[] = [];
  /** GMB-10F. */
  schedules: MockSchedule[] = [];
  /** GMB-10G. */
  series: MockSeries[] = [];
  occurrences: MockOccurrence[] = [];

  /** Every /gmb request, in order. */
  log: LoggedRequest[] = [];
  /** Requests to the BACKEND's oauth callback — the frontend must never make one. */
  callbackHits = 0;
  connectOutcome: CallbackOutcome = { gmb: "connected" };
  /** Frontend-contract violations (never affects a response). */
  violations: ContractViolation[] = [];
  /** "now" as the model's clock — what `POST /sync` writes into `next_review_sync_at`. */
  clock = NOW;

  protected replyOutcomes: Record<string, PublishOutcome[]> = {};
  protected postOutcomes: Record<string, PublishOutcome[]> = {};
  private failures: Array<{ method: string; path: RegExp; status: number; message?: string; code?: string; times: number }> = [];
  private seq = 0;
  protected readonly maxReply: number;
  protected readonly maxPost: number;
  private readonly strictIds: boolean;
  private readonly routes: RouteDef[];

  constructor(opts: GmbMockOptions = {}) {
    this.maxReply = opts.maxChars?.reply ?? 1500;
    this.maxPost = opts.maxChars?.post ?? 1500;
    this.strictIds = opts.strictIds ?? false;
    this.routes = this.buildRoutes();
    if (!opts.noAccounts) {
      this.accounts.push({ id: "acc-1", google_user_id: "google-sub-1", email: "owner@acme.example", connected: true, token_expires_at: "2099-01-01T00:00:00+00:00", created_at: NOW });
      if (!opts.noLocations) this.seedDefaultLocations();
    }
  }

  /* ------------------------------------------------------------------ seeding */

  protected seedDefaultLocations() {
    this.addLocation({ id: "loc-1", display_name: "Acme Coffee", address: "1 Main St, Springfield", is_verified: true, enabled: false, business_status: "OPEN" });
    this.addLocation({
      id: "loc-2",
      display_name: "Acme Bakery",
      address: "9 Oak Ave, Springfield",
      is_verified: null, // tri-state: not yet determined
      enabled: true,
      profile_sync_status: "OK",
      business_status: "TEMPORARILY_RELOCATED", // an open Google enum value the app has never seen
      phone_number: "+1-555-0100",
      website_uri: "https://bakery.acme.example",
      primary_category_name: "Bakery",
    });
    this.addLocation({ id: "loc-3", display_name: "Acme Roasters", address: "3 Mill Rd", is_verified: false, enabled: false });
    this.addLocation({
      id: "loc-4",
      display_name: null,
      address: null,
      is_verified: null,
      enabled: true, // enabled, yet every Google-derived field has been cleared by retention
      google_location_resource: null,
      profile_sync_status: "EXPIRED",
    });
  }

  addLocation(over: Partial<MockLocation> & { id: string }): MockLocation {
    const loc: MockLocation = {
      gmb_account_id: "acc-1",
      google_location_resource: `accounts/123/locations/${over.id}`,
      display_name: null,
      address: null,
      is_verified: true,
      enabled: false,
      last_synced_at: NOW,
      created_at: NOW,
      phone_number: null,
      website_uri: null,
      primary_category_name: null,
      regular_hours: null,
      business_status: null,
      place_id: null,
      last_profile_synced_at: null,
      profile_sync_status: "PENDING",
      profile_sync_error: null,
      // An already-synced location: its worker run finished, and the NEXT one is scheduled in the future.
      review_sync_status: "OK",
      last_review_sync_at: NOW,
      next_review_sync_at: NEXT_SYNC,
      last_review_sync_error: null,
      ...over,
    };
    this.locations.push(loc);
    return loc;
  }

  protected nextId(prefix: string) {
    this.seq += 1;
    return `${prefix}-${this.seq}`;
  }

  /** Seeds `n` reviews for a location, newest first by creation time. */
  seedReviews(locationId: string, n: number, over: Partial<MockReview> = {}) {
    for (let i = 1; i <= n; i++) {
      const created = new Date(Date.UTC(2026, 8, 19, 12, 0, 0) - i * 3_600_000).toISOString();
      this.reviews.push({
        id: `rev-${this.reviews.length + 1}`,
        gmb_location_id: locationId,
        google_review_id: `g-${this.reviews.length + 1}`,
        reviewer_display_name: `Reviewer ${this.reviews.length + 1}`,
        reviewer_profile_photo_url: null,
        reviewer_anonymous: false,
        star_rating: ((i - 1) % 5) + 1,
        comment: `Review number ${this.reviews.length + 1}: lovely place.`,
        google_create_time: created,
        google_update_time: created,
        google_reply_comment: null,
        google_reply_state: null,
        google_review_reply_url: null,
        media: [],
        reply_state: "DISCOVERED",
        last_synced_at: NOW,
        ...over,
      });
    }
  }

  seedPost(over: Partial<MockPost> & { id: string; gmb_location_id: string }): MockPost {
    const post: MockPost = {
      post_type: "UPDATE",
      title: "Autumn menu",
      body: "Our new autumn menu just dropped — pumpkin spice everything!",
      cta_text: "Order now",
      provider: "template",
      model: null,
      created_at: new Date(Date.UTC(2026, 8, 18) + this.posts.length * 1000).toISOString(),
      workflow_status: "GENERATED",
      edited_title: null,
      edited_body: null,
      edited_cta_text: null,
      edited_at: null,
      approved_title: null,
      approved_body: null,
      approved_cta_text: null,
      approved_at: null,
      published_at: null,
      publish_error: null,
      edited_cta_action_type: null,
      edited_cta_url: null,
      approved_cta_action_type: null,
      approved_cta_url: null,
      image_status: null,
      image_object_key: null,
      google_media_status: null,
      ...over,
    };
    this.posts.push(post);
    return post;
  }

  /** Test-facing: seeds a schedule row directly (there is no HTTP path to every schedule state — e.g. a
   * fixture wanting a PUBLISHING or MISSED schedule must arrange it here). Defaults to a fresh SCHEDULED
   * row for tomorrow at 09:00 in `time_zone`. */
  seedSchedule(over: Partial<MockSchedule> & { post_id: string }): MockSchedule {
    const row: MockSchedule = {
      id: this.nextId("sched"),
      status: "SCHEDULED",
      scheduled_for: "2026-09-21T03:30:00+00:00",
      time_zone: "Asia/Kolkata",
      scheduled_for_local: "2026-09-21T09:00",
      version: 1,
      created_at: NOW,
      cancelled_at: null,
      published_at: null,
      failure_reason: null,
      failure_message: null,
      ...over,
    };
    this.schedules.push(row);
    return row;
  }

  /** Test-facing: seeds a series row directly. Defaults to a fresh ACTIVE daily 09:00 series with an
   * AUTO template. */
  seedSeries(over: Partial<Omit<MockSeries, "template">> & { id: string; gmb_location_id: string } & { template?: Partial<MockSeriesTemplate> }): MockSeries {
    const { template: templateOver, ...rest } = over;
    const row: MockSeries = {
      status: "ACTIVE",
      paused_reason: null,
      frequency_unit: "DAY",
      interval: 1,
      weekdays: [],
      local_time: "09:00",
      time_zone: "Asia/Kolkata",
      start_date: "2026-09-20",
      end_date: null,
      max_occurrences: null,
      template: { topic_mode: "AUTO", topic: null, details: null, cta_text: null, cta_action_type: null, cta_url: null, ...templateOver },
      version: 1,
      pattern_version: 1,
      consecutive_failures: 0,
      consecutive_unapproved: 0,
      created_at: NOW,
      updated_at: NOW,
      paused_at: null,
      cancelled_at: null,
      completed_at: null,
      ...rest,
    };
    this.series.push(row);
    return row;
  }

  /** Test-facing: seeds one occurrence directly. Defaults to a fresh PENDING_GENERATION slot. */
  seedOccurrence(over: Partial<MockOccurrence> & { id: string; series_id: string }): MockOccurrence {
    const row: MockOccurrence = {
      occurrence_date: "2026-09-21",
      scheduled_local: "2026-09-21T09:00",
      scheduled_for: "2026-09-21T03:30:00+00:00",
      time_zone: "Asia/Kolkata",
      dst_adjusted: false,
      status: "PENDING_GENERATION",
      post_id: null,
      schedule_id: null,
      failure_reason: null,
      failure_message: null,
      created_at: NOW,
      updated_at: NOW,
      ...over,
    };
    this.occurrences.push(row);
    return row;
  }

  /** Mirrors the repository query the route layer's `_post_payload` calls to embed `schedule` on a post
   * response: the most recent schedule for this post, EXCLUDING a CANCELLED one (a cancelled schedule is
   * never surfaced there — the mutation response that cancelled it already told the caller). */
  latestScheduleForPost(postId: string): MockSchedule | null {
    const candidates = this.schedules.filter((s) => s.post_id === postId && s.status !== "CANCELLED");
    if (candidates.length === 0) return null;
    return candidates.reduce((a, b) => (a.created_at > b.created_at ? a : b));
  }
  /** Mirrors `refs_for_posts`: which series/occurrence slot (if any) generated this post. */
  seriesRefForPost(postId: string): { series_id: string; occurrence_id: string; occurrence_date: string } | null {
    const occ = this.occurrences.find((o) => o.post_id === postId);
    return occ ? { series_id: occ.series_id, occurrence_id: occ.id, occurrence_date: occ.occurrence_date } : null;
  }

  /* ------------------------------------------------------ test-facing controls */

  /** What the next publish(es) of this reply do. Unqueued publishes succeed. */
  queueReplyOutcome(reviewId: string, ...outcomes: PublishOutcome[]) {
    (this.replyOutcomes[reviewId] ??= []).push(...outcomes);
  }
  queuePostOutcome(postId: string, ...outcomes: PublishOutcome[]) {
    (this.postOutcomes[postId] ??= []).push(...outcomes);
  }
  /** Make the next `times` matching requests fail with an HTTP error (a 429, a 500, a 502 …). */
  failNext(method: string, path: RegExp, status: number, opts: { times?: number; message?: string; code?: string } = {}) {
    this.failures.push({ method, path, status, message: opts.message, code: opts.code, times: opts.times ?? 1 });
  }
  /**
   * TEST-ONLY stand-in for the review-sync worker finishing (production has no such hook). It writes exactly what
   * `ReviewSyncService.sync_location` + `save_review_sync_result` write: the terminal status, the error, the
   * reschedule, and `last_review_sync_at` — which a FAILED run does NOT update.
   */
  finishSync(locationId: string, status: Exclude<MockLocation["review_sync_status"], "PENDING">, newReviews = 0) {
    const loc = this.locations.find((l) => l.id === locationId);
    if (!loc) throw new Error(`unknown location ${locationId}`);
    loc.review_sync_status = status;
    loc.last_review_sync_error = status === "FAILED" ? "Google rate limit reached — will retry later" : null;
    if (status !== "FAILED") loc.last_review_sync_at = FINISHED_AT;
    loc.next_review_sync_at = NEXT_SYNC;
    if (newReviews > 0) this.seedReviews(locationId, newReviews, { reviewer_display_name: "Newly Synced" });
  }
  /** Retention: the review row is hard-deleted (or treated as absent past its expiry), so every read 404s. */
  expireReview(reviewId: string) {
    this.reviews = this.reviews.filter((r) => r.id !== reviewId);
    delete this.replies[reviewId];
  }
  expirePost(postId: string) {
    this.posts = this.posts.filter((p) => p.id !== postId);
  }

  requests(match: RegExp): LoggedRequest[] {
    return this.log.filter((r) => match.test(`${r.method} ${r.path}`));
  }
  count(match: RegExp): number {
    return this.requests(match).length;
  }

  /** Every route id the model serves — the drift tests compare this with `src/api/gmb.ts`. */
  routeIds(): string[] {
    return this.routes.map((r) => r.id);
  }
  /** Records a violation raised by the ADAPTER (wrong host, a request that escaped the mock). */
  recordViolation(v: ContractViolation) {
    this.violations.push(v);
  }
  assertNoViolations() {
    if (this.violations.length) {
      throw new Error(`GMB frontend-contract violations:\n${this.violations.map((v) => `  [${v.kind}] ${v.method} ${v.path} — ${v.detail}`).join("\n")}`);
    }
  }

  /* ------------------------------------------------------------------------------- entry point */

  /**
   * Answers one `/gmb/*` request exactly as the backend would, and separately records any frontend-contract
   * violation. Order mirrors FastAPI: route lookup → (rate limit / auth dependencies) → body validation → handler.
   */
  respond(req: ModelRequest): ModelResponse {
    const search = req.search ?? "";
    const raw = req.rawBody ?? "";
    this.log.push({ method: req.method, path: req.path, query: search, raw });
    const q = new URLSearchParams(search);

    const matches = this.routes.filter((r) => r.re.test(req.path));
    const route = matches.find((r) => r.method === req.method);
    this.assessRequest(req, route, matches.length > 0);

    if (!route) {
      // Real FastAPI: 405 when the path exists for another verb, otherwise 404.
      return matches.length ? starletteError(405, "Method Not Allowed") : starletteError(404, "Not Found");
    }
    const params = (req.path.match(route.re) as RegExpMatchArray).slice(1);

    if (route.id === "oauthCallback") return this.callback(q);

    const injected = this.failures.find((f) => f.times > 0 && f.method === req.method && f.path.test(req.path));
    if (injected) {
      injected.times--;
      return this.injectedFailure(injected, route);
    }

    if (route.auth && !/^Bearer\s+\S+/.test(req.authorization ?? "")) return unauthorized("Missing bearer token");

    if (this.strictIds) {
      const bad = params.find((p) => !UUID_RE.test(p));
      if (bad !== undefined) {
        return fastApi422([{ field: "path.id", message: `Input should be a valid UUID, invalid character: expected an optional prefix of \`urn:uuid:\` followed by [0-9a-fA-F-], found \`${bad[0]}\` at 1`, type: "uuid_parsing" }]);
      }
    }

    let body: Record<string, unknown> = {};
    if (route.schema) {
      const checked = validateBody(route.schema, raw, route.body === "required");
      if (checked.errors.length) return fastApi422(checked.errors);
      body = checked.body;
    }
    return route.handler({ m: req.method, p: req.path, params, q, raw, body });
  }

  private injectedFailure(f: { status: number; message?: string; code?: string }, route: RouteDef): ModelResponse {
    if (f.status === 429 && !f.message) return route.limit ? rateLimited(route.limit[0], route.limit[1]) : appError(429, "RATE_LIMITED", "Too many requests");
    if (f.status === 500) return unhandled500();
    const code = f.code ?? (f.status === 429 ? "RATE_LIMITED" : f.status === 502 ? "EXTERNAL_SERVICE_ERROR" : f.status === 409 ? "CONFLICT" : f.status === 404 ? "NOT_FOUND" : "INTERNAL_ERROR");
    return appError(f.status, code, f.message ?? `Injected ${f.status}`);
  }

  /* ---------------------------------------------- frontend-contract assertions (record only) */

  private violate(kind: ViolationKind, req: ModelRequest, detail: string) {
    this.violations.push({ kind, method: req.method, path: req.path, detail });
  }

  private assessRequest(req: ModelRequest, route: RouteDef | undefined, pathKnown: boolean) {
    const raw = req.rawBody ?? "";
    if (req.origin !== undefined && req.origin !== EXPECTED_GMB_ORIGIN) {
      this.violate("wrong_api_host", req, `addressed ${req.origin}, but E2E must only ever target ${EXPECTED_GMB_ORIGIN}`);
    }
    if (!route) {
      this.violate("unknown_gmb_route", req, pathKnown ? "the path exists, but not for this HTTP verb" : "no such backend route");
      return;
    }
    if (route.id === "oauthCallback") {
      this.callbackHits++;
      this.violate("oauth_callback_fetched", req, "Google redirects the BROWSER to the callback; the frontend must never fetch it");
      return;
    }
    if (route.body === "none" && raw.trim() !== "") {
      this.violate("body_on_bodyless_endpoint", req, `${route.id} takes no request body; FastAPI would silently ignore it, the contract forbids sending one`);
    }
    let body: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = raw.trim() === "" ? null : JSON.parse(raw);
      body = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
    } catch {
      body = null;
    }
    if (!body || !route.schema) return;

    const extra = Object.keys(body).filter((k) => !(k in (route.schema as BodySchema).fields));
    if (extra.length) this.violate("extra_keys_sent", req, `unknown key(s): ${extra.join(", ")}`);

    // The FRONTEND'S OWN policy (stricter than the backend's — see `hasFrontendControlChars`'s own comment):
    // the frontend must never SEND a control character at all, even one the backend would happily accept.
    const controls = ["body", "title", "cta_text", "cta_url", "reply_text"].filter((k) => typeof body[k] === "string" && hasFrontendControlChars(body[k] as string));
    if (controls.length) this.violate("control_characters_sent", req, `${controls.join(", ")} contain characters the frontend's own contract forbids`);

    if (route.id === "updatePost") {
      const missing = ["title", "body", "cta_text", "cta_action_type", "cta_url"].filter((k) => !(k in body));
      if (missing.length) this.violate("incomplete_post_put", req, `omitted ${missing.join(", ")} — the backend accepts it and CLEARS those fields (contract §11 requires every key)`);
      const type = (body.cta_action_type ?? null) as string | null;
      const url = (body.cta_url ?? null) as string | null;
      const bad = ctaProblem(type, url);
      if (bad) this.violate("invalid_cta_combination", req, bad);
    }
    if (route.id === "updateAutomationSettings") {
      const missing = ["status", "auto_reply_min_rating", "auto_reply_max_rating"].filter((k) => !(k in body));
      if (missing.length) this.violate("incomplete_automation_put", req, `omitted ${missing.join(", ")} — the backend silently RESETS them to their defaults (contract §5)`);
    }
    if (route.id === "updateBusinessContext" && Object.keys(body).length === 0) {
      this.violate("empty_context_put", req, "a context save with nothing changed must not be sent");
    }
  }

  /* ---------------------------------------------------------------------------- the route table */

  private find<T extends { id: string }>(list: T[], id: string): T | undefined {
    return list.find((x) => x.id === id);
  }
  private location(id: string) {
    return this.find(this.locations, id);
  }
  private static readonly NO_LOCATION = "Google Business Profile location not found";

  protected buildRoutes(): RouteDef[] {
    const R = (id: string, method: string, path: string, opts: Partial<RouteDef> & { handler: RouteDef["handler"] }): RouteDef => ({
      id,
      method,
      re: new RegExp(`^${path}$`),
      auth: true,
      body: "none",
      ...opts,
    });
    const P = "/gmb";
    return [
      R("connectOauth", "POST", `${P}/oauth/connect`, { body: "optional", schema: SCHEMAS.connect, limit: [10, 60], handler: (c) => this.connect(c) }),
      R("oauthCallback", "GET", `${P}/oauth/callback`, { auth: false, limit: [20, 60], handler: () => starletteError(500, "unreachable") }),
      R("listAccounts", "GET", `${P}/accounts`, { handler: () => ({ status: 200, body: success(this.accounts) }) }),
      R("disconnectAccount", "POST", `${P}/accounts/${ID}/disconnect`, { handler: (c) => this.disconnect(c.params[0]) }),
      R("listLocations", "GET", `${P}/accounts/${ID}/locations`, { limit: [10, 60], handler: (c) => this.discover(c.params[0], c) }),
      R("enableLocation", "POST", `${P}/locations/${ID}/enable`, { limit: [30, 60], handler: (c) => this.setEnabled(c.params[0], true) }),
      R("disableLocation", "POST", `${P}/locations/${ID}/disable`, { limit: [30, 60], handler: (c) => this.setEnabled(c.params[0], false) }),
      R("getBusinessContext", "GET", `${P}/locations/${ID}/context`, { handler: (c) => this.getContext(c.params[0]) }),
      R("updateBusinessContext", "PUT", `${P}/locations/${ID}/context`, { body: "required", schema: SCHEMAS.context, handler: (c) => this.putContext(c.params[0], c.body) }),
      R("getAutomationSettings", "GET", `${P}/locations/${ID}/automation`, { handler: (c) => this.getAutomation(c.params[0]) }),
      // GMB-11G / GMB-12H-2 read routes (added with the AUDIT-2 release review: the mock had fallen behind the
      // frontend, which already reads both on the location settings page). Read-only defaults; the write
      // routes stay unmodelled, so a test that writes them still fails loudly as an unknown route.
      // GMB-AUDIT-1/2: read routes for a SEEDED audit (the mock runs no audit worker).
      // GMB-AUDIT-4: history (from the SEEDED audits) and the report download (a 200 here becomes real PDF
      // bytes in GmbOwnerMock; errors keep the JSON envelope, as the backend does).
      R("listAudits", "GET", `${P}/audits`, { handler: (c) => this.listAudits(c.q) }),
      R("downloadAuditReport", "GET", `${P}/audits/${ID}/report\\.pdf`, { handler: (c) => this.auditReport(c.params[0]) }),
      R("getAudit", "GET", `${P}/audits/${ID}`, { handler: (c) => this.getAudit(c.params[0]) }),
      R("getAuditFindings", "GET", `${P}/audits/${ID}/findings`, { handler: (c) => this.getAuditFindings(c.params[0], c.q) }),
      // GMB-AUDIT-5: Action Center (SEEDED actions; the mock runs no follow-up worker) + recurring audits.
      R("listActions", "GET", `${P}/actions`, { handler: (c) => this.listActions(c.q) }),
      R("getActionSummary", "GET", `${P}/actions/summary`, { handler: (c) => this.actionSummary(c.q) }),
      R("getAction", "GET", `${P}/actions/${ID}`, { handler: (c) => this.getAction(c.params[0]) }),
      R("updateActionStatus", "PATCH", `${P}/actions/${ID}`, { body: "required", schema: SCHEMAS.actionStatus, limit: [60, 60], handler: (c) => this.patchAction(c.params[0], c.body) }),
      R("getAuditScheduleOptions", "GET", `${P}/audit-schedules/options`, { handler: () => ({ status: 200, body: success(this.scheduleOptions()) }) }),
      R("getLocationAuditSchedule", "GET", `${P}/locations/${ID}/audit-schedule`, { handler: (c) => this.getLocationSchedule(c.params[0]) }),
      R("createAuditSchedule", "POST", `${P}/locations/${ID}/audit-schedule`, { body: "required", schema: SCHEMAS.auditSchedule, limit: [10, 60], handler: (c) => this.createAuditSchedule(c.params[0], c.body) }),
      R("updateAuditSchedule", "PUT", `${P}/audit-schedules/${ID}`, { body: "required", schema: SCHEMAS.auditSchedule, limit: [20, 60], handler: (c) => this.updateAuditSchedule(c.params[0], c.body) }),
      R("pauseAuditSchedule", "POST", `${P}/audit-schedules/${ID}/pause`, { limit: [10, 60], handler: (c) => this.setScheduleState(c.params[0], "pause") }),
      R("resumeAuditSchedule", "POST", `${P}/audit-schedules/${ID}/resume`, { limit: [10, 60], handler: (c) => this.setScheduleState(c.params[0], "resume") }),
      R("cancelAuditSchedule", "DELETE", `${P}/audit-schedules/${ID}`, { limit: [10, 60], handler: (c) => this.setScheduleState(c.params[0], "cancel") }),
      R("getServices", "GET", `${P}/locations/${ID}/services`, { handler: (c) => this.getServices(c.params[0]) }),
      R("getPostAutomation", "GET", `${P}/locations/${ID}/automation/posts`, { handler: (c) => this.getPostAutomation(c.params[0]) }),
      R("updateAutomationSettings", "PUT", `${P}/locations/${ID}/automation`, { body: "required", schema: SCHEMAS.automation, handler: (c) => this.putAutomation(c.params[0], c.body) }),
      R("grantAutomationConsent", "POST", `${P}/locations/${ID}/automation/consent`, {
        body: "required",
        schema: SCHEMAS.automationConsent,
        limit: [20, 60],
        handler: (c) => this.grantConsent(c.params[0], c.body),
      }),
      R("revokeAutomationConsent", "POST", `${P}/locations/${ID}/automation/consent/revoke`, {
        limit: [20, 60],
        handler: (c) => this.revokeConsent(c.params[0]),
      }),
      R("listReviews", "GET", `${P}/locations/${ID}/reviews`, { handler: (c) => this.listReviews(c.params[0], c.q) }),
      R("getReview", "GET", `${P}/reviews/${ID}`, { handler: (c) => this.getReview(c.params[0]) }),
      R("syncReviews", "POST", `${P}/locations/${ID}/sync`, { limit: [30, 60], handler: (c) => this.queueSync(c.params[0]) }),
      R("generateReply", "POST", `${P}/reviews/${ID}/reply`, { limit: [20, 60], handler: (c) => this.generateReply(c.params[0], false) }),
      R("regenerateReply", "POST", `${P}/reviews/${ID}/reply/regenerate`, { limit: [20, 60], handler: (c) => this.generateReply(c.params[0], true) }),
      R("getReplyStatus", "GET", `${P}/reviews/${ID}/reply`, { handler: (c) => this.getReply(c.params[0]) }),
      R("updateReply", "PUT", `${P}/reviews/${ID}/reply`, { body: "required", schema: SCHEMAS.replyEdit, limit: [30, 60], handler: (c) => this.editReply(c.params[0], c.body) }),
      R("approveReply", "POST", `${P}/reviews/${ID}/reply/approve`, { limit: [30, 60], handler: (c) => this.approveReply(c.params[0]) }),
      R("publishReply", "POST", `${P}/reviews/${ID}/reply/publish`, { limit: [10, 60], handler: (c) => this.publishReply(c.params[0]) }),
      R("generatePost", "POST", `${P}/locations/${ID}/posts/generate`, { body: "required", schema: SCHEMAS.postGenerate, limit: [20, 60], handler: (c) => this.generatePost(c.params[0], c.body) }),
      R("listPosts", "GET", `${P}/locations/${ID}/posts`, { handler: (c) => this.listPosts(c.params[0], c.q) }),
      R("getPost", "GET", `${P}/posts/${ID}`, { handler: (c) => this.getPost(c.params[0]) }),
      R("updatePost", "PUT", `${P}/posts/${ID}`, { body: "required", schema: SCHEMAS.postEdit, limit: [30, 60], handler: (c) => this.editPost(c.params[0], c.body) }),
      R("approvePost", "POST", `${P}/posts/${ID}/approve`, { limit: [30, 60], handler: (c) => this.approvePost(c.params[0]) }),
      R("publishPost", "POST", `${P}/posts/${ID}/publish`, { limit: [10, 60], handler: (c) => this.publishPost(c.params[0]) }),

      // GMB-10F: one-time scheduling — DB-only, no Google call.
      R("createSchedule", "POST", `${P}/posts/${ID}/schedule`, { body: "required", schema: SCHEMAS.scheduleCreate, limit: [10, 60], handler: (c) => this.createSchedule(c.params[0], c.body) }),
      R("reschedulePost", "PUT", `${P}/posts/${ID}/schedule`, { body: "required", schema: SCHEMAS.scheduleReschedule, limit: [10, 60], handler: (c) => this.reschedulePost(c.params[0], c.body) }),
      R("cancelSchedule", "DELETE", `${P}/posts/${ID}/schedule`, { limit: [20, 60], handler: (c) => this.cancelSchedule(c.params[0]) }),

      // GMB-10G: recurring post series — DB-only, no Google call.
      R("createPostSeries", "POST", `${P}/locations/${ID}/post-series`, { body: "required", schema: SCHEMAS.seriesCreate, limit: [10, 60], handler: (c) => this.createSeries(c.params[0], c.body) }),
      R("listPostSeries", "GET", `${P}/locations/${ID}/post-series`, { handler: (c) => this.listSeries(c.params[0], c.q) }),
      R("getPostSeries", "GET", `${P}/post-series/${ID}`, { handler: (c) => this.getSeries(c.params[0]) }),
      R("updatePostSeries", "PUT", `${P}/post-series/${ID}`, { body: "required", schema: SCHEMAS.seriesUpdate, limit: [20, 60], handler: (c) => this.updateSeries(c.params[0], c.body) }),
      R("cancelPostSeries", "DELETE", `${P}/post-series/${ID}`, { limit: [10, 60], handler: (c) => this.cancelSeries(c.params[0]) }),
      R("pausePostSeries", "POST", `${P}/post-series/${ID}/pause`, { limit: [10, 60], handler: (c) => this.pauseSeries(c.params[0]) }),
      R("resumePostSeries", "POST", `${P}/post-series/${ID}/resume`, { limit: [10, 60], handler: (c) => this.resumeSeries(c.params[0]) }),
      R("listSeriesOccurrences", "GET", `${P}/post-series/${ID}/occurrences`, { handler: (c) => this.listOccurrences(c.params[0], c.q) }),
      R("skipOccurrence", "POST", `${P}/post-series/${ID}/occurrences/${ID}/skip`, { limit: [20, 60], handler: (c) => this.skipOccurrence(c.params[0], c.params[1]) }),

      // GMB-10D.2: owner logo. `multipart/form-data` — no JSON `schema` (see `uploadLogo`'s own comment).
      // `GMB_LOGO_UPLOAD_RATE_LIMIT_PER_HOUR` default (20/hour) — `app/core/config.py`.
      R("uploadLocationLogo", "POST", `${P}/locations/${ID}/logo`, { body: "required", limit: [20, 3600], handler: (c) => this.uploadLogo(c.params[0]) }),
      R("deleteLocationLogo", "DELETE", `${P}/locations/${ID}/logo`, { handler: (c) => this.deleteLogo(c.params[0]) }),
    ];
  }

  /* ------------------------------------------------------------------- OAuth / accounts */

  private connect(c: Ctx): ModelResponse {
    // The real service returns a Google consent URL. The model returns a same-origin landing URL instead so E2E
    // never leaves the test host — the ONE deliberate divergence in the response DATA (the envelope is real).
    void c;
    const o = this.connectOutcome;
    if (o.gmb === "connected") {
      if (!this.accounts.some((a) => a.id === "acc-new")) {
        this.accounts.push({ id: "acc-new", google_user_id: "google-sub-new", email: "second@acme.example", connected: true, token_expires_at: "2099-01-01T00:00:00+00:00", created_at: NOW });
      }
      return { status: 200, body: success({ authorization_url: "/gmb/callback?gmb=connected" }) };
    }
    return { status: 200, body: success({ authorization_url: `/gmb/callback?gmb=failed&reason=${encodeURIComponent(o.reason)}` }) };
  }

  /** `GET /gmb/oauth/callback` is a PUBLIC browser redirect: 302 to the configured frontend URL, never JSON. */
  private callback(q: URLSearchParams): ModelResponse {
    const error = q.get("error");
    const reason = error !== null ? (error === "access_denied" ? "denied" : "oauth_error") : !q.get("code") || !q.get("state") ? "invalid_state" : null;
    const location = reason ? `/gmb/callback?gmb=failed&reason=${reason}` : "/gmb/callback?gmb=failed&reason=invalid_state";
    return { status: 302, body: null, headers: { location } };
  }

  protected disconnect(accountId: string): ModelResponse {
    const acc = this.find(this.accounts, accountId);
    if (!acc) return notFound("Google account not found");
    acc.connected = false;
    // `success_response(message=...)` — BODYLESS: `data: null`, metadata null.
    return { status: 200, body: success(null, "Google account disconnected") };
  }

  /* -------------------------------------------------------------------------- locations */

  private discover(accountId: string, c: Ctx): ModelResponse {
    const acc = this.find(this.accounts, accountId);
    if (!acc) return notFound("Google account not found");
    if (!acc.connected) {
      // What the real service does for a disconnected account (token refresh against Google) was not established
      // from the code, so the model refuses to guess: it fails loudly and records that it did.
      this.violations.push({ kind: "unmodelled_backend_behavior", method: c.m, path: c.p, detail: "discovery on a DISCONNECTED account is not modelled (the frontend must never do it)" });
      return unhandled500();
    }
    return { status: 200, body: success(this.locations.filter((l) => l.gmb_account_id === accountId)) };
  }

  private setEnabled(locationId: string, enabled: boolean): ModelResponse {
    const loc = this.location(locationId);
    if (!loc) return notFound(GmbBackendModel.NO_LOCATION);
    loc.enabled = enabled;
    if (enabled && loc.profile_sync_status === "PENDING") {
      // enable == initial profile sync against (fake) Google; a failure would not block the enable.
      loc.profile_sync_status = "OK";
      loc.last_profile_synced_at = NOW;
      loc.phone_number ??= "+1-555-0199";
      loc.business_status ??= "OPEN";
    }
    return { status: 200, body: success(loc, enabled ? "Location enabled" : "Location disabled") };
  }

  /* ------------------------------------------------------- business context / automation */

  private emptyContext(locationId: string): Record<string, unknown> {
    return { gmb_location_id: locationId, business_name: null, category: null, description: null, brand_tone: null, language: "en", brand_instructions: null, forbidden_topics: null, preferred_phrases: null, sign_off: null, escalation_contact: null, time_zone: null, created_by_admin_id: null, logo_object_key: null };
  }
  /** `BusinessContextResponse.has_logo` (computed) + strips the internal `logo_object_key` — mirrors the
   * real schema's `exclude=True` exactly, so a logo key never leaks onto a response the way it would if
   * `this.contexts[locationId]` were returned as-is. */
  private presentContext(context: Record<string, unknown>): Record<string, unknown> {
    const { logo_object_key, ...rest } = context;
    return { ...rest, has_logo: Boolean(logo_object_key) };
  }
  private getContext(locationId: string): ModelResponse {
    if (!this.location(locationId)) return notFound(GmbBackendModel.NO_LOCATION);
    const context = this.contexts[locationId];
    return { status: 200, body: success(context ? this.presentContext(context) : null) };
  }
  /** `exclude_unset` partial merge. `language: null` → the persisted default "en" (cb7f729); other nulls
   * clear — INCLUDING `time_zone` (GMB-10F: `null` clears it, same rule as every other nullable field
   * here). `time_zone` is additionally IANA-shape-checked (a structural stand-in — see
   * `looksLikeIanaZone`'s own comment) before being accepted. */
  protected putContext(locationId: string, body: Record<string, unknown>): ModelResponse {
    if (!this.location(locationId)) return notFound(GmbBackendModel.NO_LOCATION);
    if ("time_zone" in body && body.time_zone !== null && typeof body.time_zone === "string" && !looksLikeIanaZone(body.time_zone)) {
      return fastApi422([{ field: "body.time_zone", message: "Value error, not a valid IANA timezone name", type: "value_error" }]);
    }
    const next: Record<string, unknown> = { ...(this.contexts[locationId] ?? this.emptyContext(locationId)) };
    for (const [key, value] of Object.entries(body)) next[key] = key === "language" && value === null ? "en" : value;
    next.updated_at = NOW;
    this.contexts[locationId] = next;
    return { status: 200, body: success(this.presentContext(next), "Business context saved") };
  }

  audits: Record<string, { audit: Record<string, unknown>; findings: Array<Record<string, unknown>> }> = {};
  /** Seeds a finished audit exactly as `GET /gmb/audits/{id}` returns it, plus its findings. */
  seedAudit(audit: Record<string, unknown>, findings: Array<Record<string, unknown>>) {
    this.audits[String(audit.id)] = { audit, findings };
  }
  private getAudit(auditId: string): ModelResponse {
    const a = this.audits[auditId];
    return a ? { status: 200, body: success(a.audit) } : notFound("Audit not found");
  }
  /* ------------------------------------------------------------------ GMB-AUDIT-5 Action Center */
  actions: Record<string, GmbAuditAction> = {};
  schedulesEnabled = true;
  auditSchedules: Record<string, GmbAuditSchedule> = {};

  seedAction(over: Partial<GmbAuditAction> & { id: string; location_id: string }): GmbAuditAction {
    const a: GmbAuditAction = {
      check_id: "PRF_001", severity: "HIGH", impact_area: "PROFILE", area: "PROFILE", title: "Add your business hours",
      recommendation: "Add regular opening hours so customers know when you're open.", sendlo_action: null,
      last_outcome: "FAIL", status: "OPEN", status_changed_at: null, completed_at: null, dismissed_at: null,
      dismiss_reason: null, verification: "PENDING", verified_at: null, verified_by_audit_id: null,
      first_detected_at: "2026-10-10T10:00:40+00:00", last_detected_at: "2026-10-10T10:00:40+00:00", times_detected: 1,
      source: { audit_id: "aud-e2e", finding_id: "F-001", audit_available: true, first_audit_id: "aud-e2e", first_finding_id: "F-001" },
      expires_at: "2026-11-09T10:00:40+00:00", version: 1,
      ...over,
    };
    this.actions[a.id] = a;
    return a;
  }

  private static readonly SEVERITY_RANK: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3, INFO: 4 };

  private inView(a: GmbAuditAction, view: string): boolean {
    const live = a.verification !== "VERIFIED_FIXED";
    if (view === "open") return live && (a.status === "OPEN" || a.status === "IN_PROGRESS");
    if (view === "completed") return live && a.status === "COMPLETED";
    if (view === "dismissed") return live && a.status === "DISMISSED";
    if (view === "fixed") return !live;
    return true;
  }

  private listActions(q: URLSearchParams): ModelResponse {
    const view = q.get("view") ?? "open";
    if (!["open", "completed", "dismissed", "fixed", "all"].includes(view)) return serviceInvalid("Unknown Action Center view");
    const page = Math.max(1, Number(q.get("page") ?? 1));
    const pageSize = Math.min(50, Math.max(1, Number(q.get("page_size") ?? 20)));
    const rank = GmbBackendModel.SEVERITY_RANK;
    const rows = Object.values(this.actions)
      .filter((a) => (!q.get("location_id") || a.location_id === q.get("location_id")) && this.inView(a, view))
      .sort((x, y) => (rank[x.severity] ?? 9) - (rank[y.severity] ?? 9) || y.last_detected_at.localeCompare(x.last_detected_at));
    return { status: 200, body: paged(rows.slice((page - 1) * pageSize, page * pageSize), page, pageSize, rows.length) };
  }

  private actionSummary(q: URLSearchParams): ModelResponse {
    const rows = Object.values(this.actions).filter((a) => !q.get("location_id") || a.location_id === q.get("location_id"));
    const count = (v: string) => rows.filter((a) => this.inView(a, v)).length;
    return { status: 200, body: success({ open: count("open"), completed: count("completed"), dismissed: count("dismissed"), fixed: count("fixed") }) };
  }

  private getAction(id: string): ModelResponse {
    const a = this.actions[id];
    return a ? { status: 200, body: success(a) } : notFound("Action not found");
  }

  private static readonly TRANSITIONS: Record<string, string[]> = {
    OPEN: ["IN_PROGRESS", "COMPLETED", "DISMISSED"],
    IN_PROGRESS: ["OPEN", "COMPLETED", "DISMISSED"],
    COMPLETED: ["OPEN"],
    DISMISSED: ["OPEN"],
  };

  private patchAction(id: string, body: unknown): ModelResponse {
    const a = this.actions[id];
    if (!a) return notFound("Action not found");
    const b = body as { status: GmbAuditAction["status"]; dismiss_reason?: GmbAuditAction["dismiss_reason"]; expected_version?: number | null };
    if (b.dismiss_reason && b.status !== "DISMISSED") return serviceInvalid("dismiss_reason is only allowed when dismissing");
    if (a.verification === "VERIFIED_FIXED") return appError(409, "ACTION_VERIFIED_FIXED", "Verified fixed");
    if (b.expected_version != null && b.expected_version !== a.version) return appError(409, "VERSION_CONFLICT", "Changed elsewhere");
    if (a.status === b.status) return { status: 200, body: success(a) };
    if (!GmbBackendModel.TRANSITIONS[a.status].includes(b.status)) return appError(409, "INVALID_STATUS_TRANSITION", "Not allowed");
    const now = new Date().toISOString();
    const next: GmbAuditAction = { ...a, status: b.status, status_changed_at: now, version: a.version + 1 };
    if (b.status === "COMPLETED") next.completed_at = now;
    if (b.status === "DISMISSED") Object.assign(next, { dismissed_at: now, dismiss_reason: b.dismiss_reason ?? null });
    if (b.status === "OPEN" || b.status === "IN_PROGRESS") Object.assign(next, { completed_at: null, dismissed_at: null, dismiss_reason: null });
    this.actions[id] = next;
    return { status: 200, body: success(next) };
  }

  /* --------------------------------------------------------------- GMB-AUDIT-5 recurring audits */
  private scheduleOptions() {
    return {
      schedules_enabled: this.schedulesEnabled,
      intervals: [
        { interval_weeks: 1, estimated_runs_per_month: 4.3 },
        { interval_weeks: 2, estimated_runs_per_month: 2.1 },
        { interval_weeks: 4, estimated_runs_per_month: 1.1 },
      ],
      weekdays: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
      uses_ai: false,
      max_schedules: 10,
    };
  }

  seedAuditSchedule(over: Partial<GmbAuditSchedule> & { id: string; location_id: string }): GmbAuditSchedule {
    const s: GmbAuditSchedule = {
      status: "ACTIVE", paused_reason: null, interval_weeks: 1, weekday: "MON", local_time: "09:00", time_zone: "Asia/Kolkata",
      next_run_at: "2026-10-12T03:30:00+00:00", next_run_local: "2026-10-12T09:00", next_run_utc_offset: "+05:30",
      last_run_at: null, last_run_status: null, last_run_reason: null, last_audit_id: null, consecutive_failures: 0,
      runs_queued: 0, usage: { estimated_runs_per_month: 4.3, uses_ai: false }, schedules_enabled: this.schedulesEnabled,
      paused_at: null, cancelled_at: null, created_at: "2026-10-11T00:00:00+00:00", updated_at: "2026-10-11T00:00:00+00:00",
      version: 1,
      ...over,
    };
    this.auditSchedules[s.id] = s;
    return s;
  }

  private liveSchedule(locationId: string): GmbAuditSchedule | undefined {
    return Object.values(this.auditSchedules).find((s) => s.location_id === locationId && s.status !== "CANCELLED");
  }

  private getLocationSchedule(locationId: string): ModelResponse {
    if (!this.location(locationId)) return notFound(GmbBackendModel.NO_LOCATION);
    return { status: 200, body: success(this.liveSchedule(locationId) ?? null) };
  }

  private schedulePattern(b: { interval_weeks: number; weekday: GmbAuditSchedule["weekday"]; local_time: string; time_zone: string }) {
    if (![1, 2, 4].includes(b.interval_weeks)) return serviceInvalid("interval_weeks must be 1, 2 or 4");
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.local_time)) return serviceInvalid("local_time must be HH:MM");
    const runs = { 1: 4.3, 2: 2.1, 4: 1.1 }[b.interval_weeks as 1 | 2 | 4];
    return {
      interval_weeks: b.interval_weeks as GmbAuditSchedule["interval_weeks"], weekday: b.weekday, local_time: b.local_time,
      time_zone: b.time_zone, next_run_local: `2026-10-19T${b.local_time}`, next_run_at: "2026-10-19T03:30:00+00:00",
      usage: { estimated_runs_per_month: runs, uses_ai: false },
    };
  }

  private createAuditSchedule(locationId: string, body: unknown): ModelResponse {
    if (!this.location(locationId)) return notFound(GmbBackendModel.NO_LOCATION);
    if (!this.schedulesEnabled) return appError(409, "SCHEDULES_DISABLED", "Recurring audits are not available yet");
    if (this.liveSchedule(locationId)) return appError(409, "SCHEDULE_EXISTS", "Already scheduled");
    const pattern = this.schedulePattern(body as never);
    if ("status" in pattern) return pattern;
    const s = this.seedAuditSchedule({ id: `sch-${Object.keys(this.auditSchedules).length + 1}`, location_id: locationId, ...pattern });
    return { status: 201, body: success(s) };
  }

  private updateAuditSchedule(id: string, body: unknown): ModelResponse {
    const s = this.auditSchedules[id];
    if (!s) return notFound("Audit schedule not found");
    if (s.status === "CANCELLED") return appError(409, "SCHEDULE_CANCELLED", "Cancelled");
    const b = body as { expected_version?: number | null };
    if (b.expected_version != null && b.expected_version !== s.version) return appError(409, "VERSION_CONFLICT", "Changed elsewhere");
    const pattern = this.schedulePattern(body as never);
    if ("status" in pattern) return pattern;
    const next = { ...s, ...pattern, version: s.version + 1, ...(s.status === "ACTIVE" ? {} : { next_run_at: null, next_run_local: null }) };
    this.auditSchedules[id] = next;
    return { status: 200, body: success(next) };
  }

  private setScheduleState(id: string, op: "pause" | "resume" | "cancel"): ModelResponse {
    const s = this.auditSchedules[id];
    if (!s) return notFound("Audit schedule not found");
    const now = new Date().toISOString();
    let next: GmbAuditSchedule = s;
    if (op === "pause") {
      if (s.status === "CANCELLED") return appError(409, "INVALID_SCHEDULE_STATE", "Only an active schedule can be paused");
      next = { ...s, status: "PAUSED", paused_reason: "OWNER", paused_at: now, next_run_at: null, next_run_local: null };
    } else if (op === "resume") {
      if (!this.schedulesEnabled) return appError(409, "SCHEDULES_DISABLED", "Recurring audits are not available yet");
      if (s.status === "CANCELLED") return appError(409, "INVALID_SCHEDULE_STATE", "Only a paused schedule can be resumed");
      next = { ...s, status: "ACTIVE", paused_reason: null, paused_at: null, consecutive_failures: 0,
               next_run_at: "2026-10-19T03:30:00+00:00", next_run_local: `2026-10-19T${s.local_time}` };
    } else if (s.status !== "CANCELLED") {
      next = { ...s, status: "CANCELLED", cancelled_at: now, next_run_at: null, next_run_local: null };
    }
    next = next === s ? s : { ...next, version: s.version + 1 };
    this.auditSchedules[id] = next;
    return { status: 200, body: success(next) };
  }

  /** GET /audits: seeded audits newest first, as `GmbAuditHistoryItem`s (location/status filters, paging). */
  private listAudits(q: URLSearchParams): ModelResponse {
    const page = Math.max(1, Number(q.get("page") ?? 1));
    const pageSize = Math.min(50, Math.max(1, Number(q.get("page_size") ?? 20)));
    const rows = Object.values(this.audits)
      .map((a) => a.audit as unknown as GmbAudit)
      .filter((a) => (!q.get("location_id") || a.location_id === q.get("location_id")) && (!q.get("status") || a.status === q.get("status")))
      .sort((x, y) => String(y.created_at).localeCompare(String(x.created_at)));
    const items = rows.slice((page - 1) * pageSize, page * pageSize).map((a): GmbAuditHistoryItem => {
      const r = a.result ?? null;
      const finished = a.status === "COMPLETED" || a.status === "PARTIAL";
      return {
        id: a.id, location_id: a.location_id, location_name: a.business?.name ?? null, location_name_available: !!a.business?.name,
        status: a.status, is_terminal: a.is_terminal, failure_reason: a.failure_reason ?? null, created_at: a.created_at ?? "",
        completed_at: a.completed_at ?? null, overall_score: r?.overall_score ?? null, overall_band: r?.overall_band ?? null,
        risk_gate: r?.risk_gate ?? null, coverage_pct: r?.coverage_pct ?? null, confidence_label: r?.confidence_label ?? null,
        analysis_source: a.analysis_source ?? null, evidence_available: !!a.evidence_available,
        report_available: finished && !!r, result_expires_at: a.result_expires_at ?? null,
      };
    });
    return { status: 200, body: paged(items, page, pageSize, rows.length) };
  }
  /** GET /audits/{id}/report.pdf: 404 unknown, 409 when there is no finished result, else 200 (bytes added by the mock). */
  auditReport(auditId: string): ModelResponse {
    const a = this.audits[auditId]?.audit as unknown as GmbAudit | undefined;
    if (!a) return notFound("Audit not found");
    if (!(a.status === "COMPLETED" || a.status === "PARTIAL") || !a.result) {
      return { status: 409, body: { success: false, message: "No report", data: null, errors: [{ code: "REPORT_NOT_AVAILABLE" }], metadata: errMeta() } };
    }
    return { status: 200, body: success({ pdf: true }) };
  }
  private getAuditFindings(auditId: string, q: URLSearchParams): ModelResponse {
    const a = this.audits[auditId];
    if (!a) return notFound("Audit not found");
    const items = a.findings.filter(
      (f) => (!q.get("domain") || f.impact_area === q.get("domain")) && (!q.get("outcome") || f.outcome === q.get("outcome")),
    );
    return { status: 200, body: success({ audit_id: auditId, status: a.audit.status, count: items.length, findings: items }) };
  }
  /** GET /locations/{id}/services: no Google or owner services in the mock (`GmbServicesView`). */
  private getServices(locationId: string): ModelResponse {
    if (!this.location(locationId)) return notFound(GmbBackendModel.NO_LOCATION);
    return { status: 200, body: success({ items: [], eligible_for_auto_count: 0, owner_services_count: 0, owner_services_limit: 50 }) };
  }
  /** GET /locations/{id}/automation/posts: approval required, no consent (`GmbPostAutomation`). */
  private getPostAutomation(locationId: string): ModelResponse {
    if (!this.location(locationId)) return notFound(GmbBackendModel.NO_LOCATION);
    const automation = this.automations[locationId] ?? this.defaultAutomation(locationId);
    return {
      status: 200,
      body: success({
        gmb_location_id: locationId,
        post_mode: "APPROVAL_REQUIRED",
        effective_post_mode: "APPROVAL_REQUIRED",
        feature_enabled: true,
        automation_status: automation.status,
        post_automation_consent: null,
        current_post_consent_text_version: "gmb-post-automation-consent-e2e",
      }),
    };
  }
  private getAutomation(locationId: string): ModelResponse {
    if (!this.location(locationId)) return notFound(GmbBackendModel.NO_LOCATION);
    return { status: 200, body: success(this.automationWithConsent(locationId)) };
  }
  private defaultAutomation(locationId: string) {
    return { gmb_location_id: locationId, status: "AUTOMATION_ENABLED", auto_reply_min_rating: 3, auto_reply_max_rating: 5, reply_mode: "APPROVAL_REQUIRED" };
  }
  /** GMB-9D: the settings object PLUS the location's current (unrevoked-if-any, else most-recently-
   * revoked) consent — the exact shape `AutomationSettingsResponse.automation_consent` returns.
   * GMB-9H: `current_consent_text_version` is always the mock's live `CONSENT_TEXT_VERSION` constant,
   * on EVERY response, whether or not this location has ever had a consent granted — matching the
   * real backend's plain-field-default (see `AutomationSettingsResponse.current_consent_text_version`
   * 's own docstring). */
  private automationWithConsent(locationId: string) {
    const settings = (this.automations[locationId] ??= this.defaultAutomation(locationId));
    return { ...settings, automation_consent: this.consents[locationId] ?? null, current_consent_text_version: CONSENT_TEXT_VERSION };
  }
  /** Full replacement with the SERVER'S defaults for anything omitted. `reply_mode` is preserved —
   * this PUT can never touch it (GMB-9D: `SCHEMAS.automation`'s `extra: "forbid"` already rejects a
   * `reply_mode` key in the body before this handler ever runs). */
  private putAutomation(locationId: string, body: Record<string, unknown>): ModelResponse {
    if (!this.location(locationId)) return notFound(GmbBackendModel.NO_LOCATION);
    const status = String(body.status ?? "AUTOMATION_ENABLED");
    const min = Number(body.auto_reply_min_rating ?? 3);
    const max = Number(body.auto_reply_max_rating ?? 5);
    if (min < 1 || min > 5 || max < 1 || max > 5) return serviceInvalid("auto_reply_min_rating/auto_reply_max_rating must be between 1 and 5");
    if (min > max) return serviceInvalid("auto_reply_min_rating must be <= auto_reply_max_rating");
    const replyMode = this.automations[locationId]?.reply_mode ?? "APPROVAL_REQUIRED";
    this.automations[locationId] = { gmb_location_id: locationId, status, auto_reply_min_rating: min, auto_reply_max_rating: max, reply_mode: replyMode };
    return { status: 200, body: success(this.automationWithConsent(locationId), "Automation settings saved") };
  }

  /**
   * GMB-9D: the ONLY path that may move `reply_mode` to `AUTO_4_5` — rejects a duplicate grant
   * while one is already active (409), same as the real backend's partial-unique-index-backed check.
   * GMB-9H/9I: also rejects a `consent_text_version` that doesn't match the mock's live
   * `CONSENT_TEXT_VERSION` exactly, the same 422 shape `serviceInvalid` gives every other
   * service-level `ValidationException` — mirrors `GmbReplyConsentService.grant`'s own exact-match
   * check. This is what lets an E2E test actually prove "the frontend submits the backend-provided
   * value, not a stale hardcoded one" (a wrong value now genuinely fails, not just goes unnoticed).
   */
  private grantConsent(locationId: string, body: Record<string, unknown>): ModelResponse {
    if (!this.location(locationId)) return notFound(GmbBackendModel.NO_LOCATION);
    const current = this.consents[locationId];
    if (current && current.revoked_at === null) return conflict("Automation consent is already active for this location");
    const version = String(body.consent_text_version ?? "");
    if (version !== CONSENT_TEXT_VERSION) return serviceInvalid("consent_text_version does not match the current required version");
    this.consents[locationId] = {
      granted_at: this.clock,
      granted_by_user_id: "owner-1",
      effective_from: this.clock,
      revoked_at: null,
      revoked_by_user_id: null,
      consent_text_version: version,
    };
    const settings = (this.automations[locationId] ??= this.defaultAutomation(locationId));
    settings.reply_mode = "AUTO_4_5";
    return { status: 200, body: success(this.automationWithConsent(locationId), "Automation consent granted") };
  }
  /** GMB-9D: 404s if no consent is currently active — mirrors the real backend's own check. GMB-9H:
   * also records `revoked_by_user_id`, the same fixed owner id `grantConsent` uses for
   * `granted_by_user_id` (single-owner-per-location — this mock never models a second collaborator). */
  private revokeConsent(locationId: string): ModelResponse {
    if (!this.location(locationId)) return notFound(GmbBackendModel.NO_LOCATION);
    const current = this.consents[locationId];
    if (!current || current.revoked_at !== null) return notFound("No active automation consent for this location");
    current.revoked_at = this.clock;
    current.revoked_by_user_id = "owner-1";
    const settings = (this.automations[locationId] ??= this.defaultAutomation(locationId));
    settings.reply_mode = "APPROVAL_REQUIRED";
    return { status: 200, body: success(this.automationWithConsent(locationId), "Automation consent revoked") };
  }

  /* ------------------------------------------------------------------------------ reviews */

  /** FastAPI `Query(ge=1)` / `Query(ge=1, le=100)`. */
  private pageParams(q: URLSearchParams): { page: number; size: number } | ModelResponse {
    const errors: FastApiError[] = [];
    const read = (name: string, dflt: number, min: number, max: number | null) => {
      const raw = q.get(name);
      if (raw === null) return dflt;
      if (!/^\s*[+-]?\d+\s*$/.test(raw)) {
        errors.push({ field: `query.${name}`, message: "Input should be a valid integer, unable to parse string as an integer", type: "int_parsing" });
        return dflt;
      }
      const n = Number(raw);
      if (n < min) errors.push({ field: `query.${name}`, message: `Input should be greater than or equal to ${min}`, type: "greater_than_equal" });
      else if (max !== null && n > max) errors.push({ field: `query.${name}`, message: `Input should be less than or equal to ${max}`, type: "less_than_equal" });
      return n;
    };
    const page = read("page", 1, 1, null);
    const size = read("page_size", 20, 1, 100);
    return errors.length ? fastApi422(errors) : { page, size };
  }
  private listReviews(locationId: string, q: URLSearchParams): ModelResponse {
    const p = this.pageParams(q);
    if ("status" in p) return p;
    if (!this.location(locationId)) return notFound(GmbBackendModel.NO_LOCATION);
    const all = this.reviews.filter((x) => x.gmb_location_id === locationId).sort((a, b) => b.google_create_time.localeCompare(a.google_create_time));
    // GMB-9H/9I: ONE pass over the already-fetched page attaches each row's reply summary from the
    // in-memory `replies` map — no per-row lookup loop simulating a real N+1, matching the real
    // backend's own single batched query for the page.
    return { status: 200, body: paged(all.slice((p.page - 1) * p.size, p.page * p.size).map((r) => this.presentReviewWithReply(r)), p.page, p.size, all.length) };
  }
  private getReview(reviewId: string): ModelResponse {
    const rev = this.find(this.reviews, reviewId);
    return rev ? { status: 200, body: success(this.presentReviewWithReply(rev)) } : notFound("Review not found");
  }
  /** GMB-9H: `reply` — a SUMMARY of this review's current attempt (a subset of `MockReply`'s own
   * fields, matching `GmbReviewReplySummary` exactly), or `null` if none has ever been generated. */
  private presentReviewWithReply(r: MockReview): MockReview & { reply: Record<string, unknown> | null } {
    const reply = this.replies[r.id];
    const summary = reply
      ? {
          workflow_status: reply.workflow_status,
          origin: reply.origin,
          approved_by: reply.approved_by,
          published_text: reply.published_text,
          published_at: reply.published_at,
          publish_error: reply.publish_error,
          hold_reason: reply.hold_reason,
        }
      : null;
    return { ...presentReview(r), reply: summary };
  }
  /**
   * `ReviewQueryService.request_sync` (backend commit 025804834038a858c702a1fe58d37e616e276d02,
   * "gmb - harden review sync pending", GMB-I1-PHASE-2 — see `docs/GMB_FRONTEND_INTEGRATION.md`'s
   * `POST /gmb/locations/{id}/sync` note). Before queueing, the SAME three gates the worker's own
   * `get_due_for_review_sync` selects on: `enabled`, the owning account `connected`, and
   * `google_location_resource` present. An ineligible location is refused outright — 409
   * `{code:"CONFLICT", message:"This location can't be synced right now"}` — never mutated, never
   * silently queued into a PENDING the worker could never resolve.
   *
   * An eligible location atomically gets `next_review_sync_at = now` AND `review_sync_status =
   * PENDING` (`markQueued`) — the exact write `GmbLocationRepository.mark_queued` performs. `data:
   * null`, message unchanged from before this phase.
   */
  protected queueSync(locationId: string): ModelResponse {
    const loc = this.location(locationId);
    if (!loc) return notFound(GmbBackendModel.NO_LOCATION);
    const account = this.find(this.accounts, loc.gmb_account_id);
    if (!loc.enabled || !account?.connected || loc.google_location_resource === null) {
      return conflict("This location can't be synced right now");
    }
    this.markQueued(loc);
    return { status: 200, body: success(null, "Review sync queued") };
  }
  /** The atomic queue-time write (see `queueSync`'s own docstring). Deliberately separate from
   * `finishSync` (the worker's own terminal write) — same reasoning the real repository's
   * `mark_queued`/`save_review_sync_result` split documents. */
  protected markQueued(loc: MockLocation) {
    loc.next_review_sync_at = this.clock;
    loc.review_sync_status = "PENDING";
  }

  /* -------------------------------------------------------------------------------- replies */

  private replyOf(reviewId: string): { review: MockReview; reply: MockReply | undefined } | ModelResponse {
    const review = this.find(this.reviews, reviewId);
    if (!review) return notFound("Review not found");
    return { review, reply: this.replies[reviewId] };
  }
  private replyEnvelope(reply: MockReply | null): Envelope {
    return success({ status: reply ? "ready" : "none", reply });
  }
  private getReply(reviewId: string): ModelResponse {
    const r = this.replyOf(reviewId);
    if ("status" in r) return r;
    return { status: 200, body: this.replyEnvelope(r.reply ?? null) };
  }
  /** Every draft this HTTP-only mock creates through the normal generate flow is owner-triggered — see
   * `seedReply` for how a test represents an AUTOMATION-origin one instead. */
  private newDraft(review: MockReview, attempt: number): MockReply {
    const text = `Thank you, ${review.reviewer_display_name ?? "friend"}! We loved having you (draft ${attempt}).`;
    return {
      attempt, reply_text: text, char_count: chars(text), provider: "template", model: null, created_at: NOW,
      workflow_status: "GENERATED", edited_at: null, approved_text: null, approved_at: null, published_at: null,
      publish_error: null, origin: "OWNER", approved_by: null, published_text: null, hold_reason: null,
    };
  }
  /**
   * GMB-9H/9I: TEST-ONLY — directly seeds (or replaces) this review's CURRENT reply attempt, for a
   * scenario the normal HTTP generate/edit/approve/publish flow cannot reach on its own (there is no
   * automation worker in this mock, so an AUTOMATION-origin or held attempt must be constructed
   * directly). Defaults to a plain OWNER draft; override `origin`/`workflow_status`/`hold_reason`/etc.
   * for a held-automation scenario, e.g. `seedReply("rev-1", { origin: "AUTOMATION", workflow_status:
   * "APPROVED", approved_by: "AUTOMATION_RULE", hold_reason: "CONSENT_REVOKED" })`.
   */
  seedReply(reviewId: string, over: Partial<MockReply> = {}): MockReply {
    const review = this.find(this.reviews, reviewId);
    if (!review) throw new Error(`unknown review ${reviewId}`);
    const existing = this.replies[reviewId];
    this.replies[reviewId] = { ...(existing ?? this.newDraft(review, 1)), ...over };
    return this.replies[reviewId];
  }
  private generateReply(reviewId: string, regenerate: boolean): ModelResponse {
    const r = this.replyOf(reviewId);
    if ("status" in r) return r;
    const loc = r.review.gmb_location_id;
    // The automation gate comes FIRST — even the idempotent "return the existing draft" call is refused when disabled.
    if ((this.automations[loc] ?? this.defaultAutomation(loc)).status === "AUTOMATION_DISABLED") return conflict("AI reply generation is disabled for this location");
    if (!regenerate && r.reply) return { status: 200, body: this.replyEnvelope(r.reply) };
    if (regenerate && r.reply && ["APPROVED", "PUBLISHED", "PUBLISH_FAILED", "CONFLICT"].includes(r.reply.workflow_status ?? "")) {
      return conflict("This reply has already been approved or published. Edit it explicitly before requesting a new AI draft.");
    }
    const total = r.reply?.attempt ?? 0;
    if (total >= 5) return attemptCap();
    this.replies[reviewId] = this.newDraft(r.review, total + 1);
    return { status: 200, body: this.replyEnvelope(this.replies[reviewId]) };
  }
  /** `edit()` from ANY state lands on EDITED; it does not touch `publish_error` or the frozen approval. */
  protected editReply(reviewId: string, body: Record<string, unknown>): ModelResponse {
    const r = this.replyOf(reviewId);
    if ("status" in r) return r;
    if (!r.reply) return notFound("No reply draft exists for this review");
    const text = body.reply_text as string;
    const shape = basicShape(text, 5, this.maxReply);
    if (!shape.ok) return serviceInvalid(`Invalid reply text (${shape.reason})`);
    Object.assign(r.reply, { reply_text: text, char_count: chars(text), workflow_status: "EDITED", edited_at: NOW });
    return { status: 200, body: this.replyEnvelope(r.reply) };
  }
  /**
   * GMB-I3-PHASE-2 (`I3_REPLY_APPROVE_STATE_COMMIT`): only callable from `GENERATED`/`EDITED` —
   * `APPROVED`/`PUBLISHED`/`PUBLISH_FAILED`/`CONFLICT` are all rejected with 409 before touching
   * anything (never re-freezing `approved_text`/`approved_at`/`approved_by`). `CONFLICT` gets the SAME
   * wording `publishReply` already uses for that state (`REPLY_CONFLICT_MESSAGE`, a single source of
   * truth mirroring the real backend's own `_mark_conflict`/`approve()` sharing), not the generic
   * message — a bare re-approve without an intervening `edit()` is not a shortcut out of `CONFLICT`,
   * it fails identically to skipping straight to publish. There is no `PUBLISH_UNKNOWN` for replies.
   * GMB-9C: `approved_by` is still set to `"OWNER"` on the ONE path that reaches it (the mock's only
   * path that can ever set it manually — see `newDraft`'s own comment for the `AUTOMATION_RULE` case).
   */
  protected approveReply(reviewId: string): ModelResponse {
    const r = this.replyOf(reviewId);
    if ("status" in r) return r;
    if (!r.reply) return notFound("No reply draft exists for this review");
    const status = r.reply.workflow_status ?? "";
    if (!APPROVABLE_WORKFLOW_STATES.has(status)) {
      return conflict(status === "CONFLICT" ? REPLY_CONFLICT_MESSAGE : REPLY_APPROVE_ALREADY_PAST_DRAFT_MESSAGE);
    }
    Object.assign(r.reply, { workflow_status: "APPROVED", approved_text: r.reply.reply_text, approved_at: NOW, approved_by: "OWNER" });
    return { status: 200, body: this.replyEnvelope(r.reply) };
  }
  private publishReply(reviewId: string): ModelResponse {
    const r = this.replyOf(reviewId);
    if ("status" in r) return r;
    const { review, reply } = r;
    const status = reply?.workflow_status ?? "";
    // `_locked_publishable_draft`: only APPROVED / PUBLISHED / PUBLISH_FAILED with an approved_text. CONFLICT is NOT
    // publishable — it gets the generic "must be approved" 409, not the conflict message.
    if (!reply) return conflict("This reply must be approved before it can be published");
    if (!["APPROVED", "PUBLISHED", "PUBLISH_FAILED"].includes(status) || !reply.approved_text) return conflict("This reply must be approved before it can be published");
    if (status === "PUBLISHED") return { status: 200, body: this.replyEnvelope(reply) };
    const outcome = this.replyOutcomes[reviewId]?.shift() ?? "success";
    if (outcome === "ratelimit") return rateLimited(10, 60);
    if (outcome === "conflict") {
      Object.assign(reply, { workflow_status: "CONFLICT", publish_error: "Google already has a different reply for this review" });
      review.google_reply_comment = "Thanks for visiting! — The Acme team (posted directly on Google)";
      review.google_reply_state = "APPROVED";
      return conflict(REPLY_CONFLICT_MESSAGE);
    }
    if (outcome === "fail" || outcome === "unknown") {
      const error = "Google did not confirm the reply as submitted (reviewReplyState='REJECTED')";
      Object.assign(reply, { workflow_status: "PUBLISH_FAILED", publish_error: error });
      return externalFailure(`Publishing the reply failed: ${error}`);
    }
    Object.assign(reply, { workflow_status: "PUBLISHED", published_at: "2026-09-20T11:00:00+00:00", publish_error: null, published_text: reply.approved_text });
    review.google_reply_comment = reply.approved_text;
    review.google_reply_state = "APPROVED";
    return { status: 200, body: this.replyEnvelope(reply) };
  }

  /* ---------------------------------------------------------------------------------- posts */

  /** `GmbPostResponse`'s `image_url` computed field, plus the additive `schedule`/`series` the route
   * layer's `_post_payload` embeds on every read — exactly mirrored here so `image_object_key` (an
   * internal field, never serialised on the real backend either) never appears on a response. */
  private presentPost(post: MockPost): Record<string, unknown> {
    const { image_object_key: _key, ...rest } = post;
    void _key;
    const schedule = this.latestScheduleForPost(post.id);
    const ref = this.seriesRefForPost(post.id);
    return {
      ...rest,
      image_url: post.image_status === "SUCCEEDED" && post.image_object_key ? `https://gmb-post-images.ci.invalid/${post.image_object_key}` : null,
      schedule: schedule ? presentSchedule(schedule) : null,
      series: ref,
    };
  }
  private listPosts(locationId: string, q: URLSearchParams): ModelResponse {
    const p = this.pageParams(q);
    if ("status" in p) return p;
    if (!this.location(locationId)) return notFound(GmbBackendModel.NO_LOCATION);
    const all = this.posts.filter((x) => x.gmb_location_id === locationId).sort((a, b) => b.created_at.localeCompare(a.created_at));
    return { status: 200, body: paged(all.slice((p.page - 1) * p.size, p.page * p.size).map((post) => this.presentPost(post)), p.page, p.size, all.length) };
  }
  private getPost(postId: string): ModelResponse {
    const post = this.find(this.posts, postId);
    return post ? { status: 200, body: success(this.presentPost(post)) } : notFound("Generated post not found");
  }
  private generatePost(locationId: string, body: Record<string, unknown>): ModelResponse {
    if (!this.location(locationId)) return notFound(GmbBackendModel.NO_LOCATION);
    const type = body.post_type as MockPost["post_type"];
    const blank = (v: unknown) => typeof v !== "string" || v.trim() === "";
    if (type === "OFFER" && blank(body.offer_details)) return serviceInvalid("offer_details is required when post_type is OFFER");
    if (type === "EVENT" && blank(body.event_details)) return serviceInvalid("event_details is required when post_type is EVENT");
    const topic = typeof body.topic === "string" && body.topic.trim() ? body.topic.trim() : type.toLowerCase();
    const detail = type === "OFFER" ? (body.offer_details as string) : type === "EVENT" ? (body.event_details as string) : typeof body.details === "string" ? body.details : "";
    const post = this.seedPost({
      id: this.nextId("post"),
      gmb_location_id: locationId,
      post_type: type,
      title: `${topic} — draft`,
      body: `Fresh from Acme: ${topic}. ${detail}`.trim().padEnd(20, "."),
      cta_text: typeof body.cta_text === "string" && body.cta_text ? body.cta_text : null,
      created_at: new Date(Date.UTC(2026, 8, 20, 9, 0, 0) + this.posts.length * 1000).toISOString(),
    });
    return { status: 200, body: success(post) };
  }
  /**
   * FULL replacement of the five editable fields — but ONLY because the schema defaults every omitted key to null,
   * so an omitted key clears its field. `edit()` runs from ANY state, lands on EDITED, clears the Google resource,
   * and does NOT touch `publish_error`.
   */
  protected editPost(postId: string, body: Record<string, unknown>): ModelResponse {
    const post = this.find(this.posts, postId);
    if (!post) return notFound("Generated post not found");
    const text = body.body as string;
    const title = (body.title ?? null) as string | null;
    const ctaText = (body.cta_text ?? null) as string | null;
    const type = (body.cta_action_type ?? null) as string | null;
    const url = (body.cta_url ?? null) as string | null;
    const checks: Array<[string, Shape]> = [
      ["Invalid post body", basicShape(text, 10, this.maxPost)],
      ["Invalid post title", optionalField(title, 255)],
      ["Invalid CTA text", optionalField(ctaText, 255)],
      ["Invalid structured CTA", structuredCta(type, url)],
    ];
    for (const [label, shape] of checks) if (!shape.ok) return serviceInvalid(`${label} (${shape.reason})`);
    // GMB-10F: editing a post with a SCHEDULED schedule cancels it (the approved content is about to
    // change, so the old approval and its time no longer apply); refused while the scheduler is already
    // publishing it. Mirrors `GmbPostPublishingService.edit`'s own `_schedules.cancel_scheduled_for_post`.
    const active = this.latestScheduleForPost(postId);
    if (active?.status === "PUBLISHING") return conflict("This post is being published by its schedule right now and cannot be edited; check its status again in a moment");
    if (active?.status === "SCHEDULED") Object.assign(active, { status: "CANCELLED", cancelled_at: NOW });
    Object.assign(post, {
      edited_title: title,
      edited_body: text,
      edited_cta_text: ctaText,
      edited_cta_action_type: type,
      edited_cta_url: url,
      workflow_status: "EDITED",
      edited_at: NOW,
      // GMB-10E: the owner's explicit edit is the sanctioned recovery from an unconfirmed media outcome.
      google_media_status: null,
    });
    return { status: 200, body: success(this.presentPost(post)) };
  }
  /**
   * GMB-I3-PHASE-1 (`I3_POST_APPROVE_STATE_COMMIT`): only callable from `GENERATED`/`EDITED` — every
   * other state, INCLUDING `PUBLISH_UNKNOWN`, is rejected with 409 before touching anything. This
   * closes the confirmed duplicate-post vulnerability the pre-I3 model used to faithfully reproduce
   * (`PUBLISH_UNKNOWN -> approve -> publish -> blind Google create`, since approve never used to clear
   * or check `google_post_resource_id`'s equivalent state at all): `edit()` remains the ONLY way out of
   * `PUBLISH_UNKNOWN`, exactly as documented.
   */
  protected approvePost(postId: string): ModelResponse {
    const post = this.find(this.posts, postId);
    if (!post) return notFound("Generated post not found");
    const status = post.workflow_status ?? "";
    if (!APPROVABLE_WORKFLOW_STATES.has(status)) {
      return conflict(status === "PUBLISH_UNKNOWN" ? POST_PUBLISH_UNKNOWN_MESSAGE : POST_APPROVE_ALREADY_PAST_DRAFT_MESSAGE);
    }
    const edited = post.edited_body !== null;
    Object.assign(post, {
      workflow_status: "APPROVED",
      approved_title: edited ? post.edited_title : post.title,
      approved_body: edited ? post.edited_body : post.body,
      approved_cta_text: edited ? post.edited_cta_text : post.cta_text,
      approved_cta_action_type: post.edited_cta_action_type,
      approved_cta_url: post.edited_cta_url,
      approved_at: NOW,
    });
    return { status: 200, body: success(this.presentPost(post)) };
  }
  private publishPost(postId: string): ModelResponse {
    const post = this.find(this.posts, postId);
    if (!post) return notFound("Generated post not found");
    const status = post.workflow_status ?? "";
    if (!["APPROVED", "PUBLISHED", "PUBLISH_FAILED"].includes(status)) {
      if (status === "PUBLISH_UNKNOWN") {
        return conflict(POST_PUBLISH_UNKNOWN_MESSAGE);
      }
      return conflict("This post must be approved before it can be published");
    }
    if (status === "PUBLISHED") return { status: 200, body: success(this.presentPost(post)) };
    // GMB-10F: publish-now atomically supersedes a SCHEDULED schedule; refused if the scheduler has
    // already claimed it. Mirrors `GmbPostPublishingService._publish_impl`'s own supersede/refuse split.
    const active = this.latestScheduleForPost(postId);
    if (active?.status === "PUBLISHING") return conflict("This post is already being published by its schedule; check its status again in a moment");
    if (active?.status === "SCHEDULED") Object.assign(active, { status: "CANCELLED", cancelled_at: NOW });
    if (post.post_type !== "UPDATE") {
      const required = post.post_type === "EVENT" ? "event scheduling" : "offer";
      const error = `Publishing ${post.post_type} posts is not currently supported — Google requires structured ${required} data this product does not capture`;
      Object.assign(post, { workflow_status: "PUBLISH_FAILED", publish_error: error });
      return externalFailure(`Publishing the post failed: ${error}`);
    }
    const outcome = this.postOutcomes[postId]?.shift() ?? "success";
    if (outcome === "ratelimit") return rateLimited(10, 60);
    if (outcome === "unknown") {
      const error = "Publish outcome could not be confirmed after a network failure; a post may have been created — verify directly on Google Business Profile before editing and republishing";
      Object.assign(post, { workflow_status: "PUBLISH_UNKNOWN", publish_error: error });
      return externalFailure(`Publishing the post failed: ${error}`);
    }
    if (outcome === "fail" || outcome === "conflict") {
      const error = "Google did not confirm the post as submitted (state='REJECTED')";
      Object.assign(post, { workflow_status: "PUBLISH_FAILED", publish_error: error });
      return externalFailure(`Publishing the post failed: ${error}`);
    }
    Object.assign(post, { workflow_status: "PUBLISHED", published_at: "2026-09-20T11:00:00+00:00", publish_error: null });
    return { status: 200, body: success(this.presentPost(post)) };
  }

  /* ------------------------------------------------------------------- GMB-10F: one-time scheduling */

  private static readonly NO_SCHEDULE = "This post has no schedule";

  protected createSchedule(postId: string, body: Record<string, unknown>): ModelResponse {
    const post = this.find(this.posts, postId);
    if (!post) return notFound("Generated post not found");
    if (post.workflow_status === "PUBLISHED") return conflict("This post has already been published and cannot be scheduled");
    if (!["APPROVED", "PUBLISH_FAILED"].includes(post.workflow_status ?? "")) return conflict("Only an approved post can be scheduled; approve it first");
    if (post.post_type !== "UPDATE") return serviceInvalid("Only Update posts can be scheduled");
    const local = body.scheduled_for_local as string;
    if (!LOCAL_TIME_PATTERN_RE.test(local)) return serviceInvalid("scheduled_for_local must be formatted YYYY-MM-DDTHH:MM");
    const tz = (body.time_zone ?? null) as string | null;
    if (tz !== null && !looksLikeIanaZone(tz)) return serviceInvalid("time_zone must be a real IANA timezone name");
    const zone = tz ?? this.contexts[post.gmb_location_id]?.time_zone ?? null;
    if (!zone) return serviceInvalid("time_zone is required: no default timezone is set for this location");
    const existing = this.latestScheduleForPost(postId);
    if (existing && ["SCHEDULED", "PUBLISHING"].includes(existing.status)) return conflict("This post already has an active schedule; reschedule or cancel it");
    // This mock has no real tz database (see `looksLikeIanaZone`'s own comment) — it stores the
    // execution instant as the local wall time treated as UTC (`utc_offset` therefore always reads
    // "+00:00" for a mock-created schedule; a SEEDED schedule, via `seedSchedule`, can still carry a
    // real non-zero offset for a fixture that needs one).
    const row = this.seedSchedule({
      id: this.nextId("sched"),
      post_id: postId,
      time_zone: zone as string,
      scheduled_for_local: local,
      scheduled_for: `${local}:00Z`,
    });
    return { status: 200, body: success(presentSchedule(row), "Post scheduled") };
  }

  protected reschedulePost(postId: string, body: Record<string, unknown>): ModelResponse {
    const post = this.find(this.posts, postId);
    if (!post) return notFound("Generated post not found");
    const latest = this.latestScheduleForPost(postId);
    if (!latest) return notFound(GmbBackendModel.NO_SCHEDULE);
    if (latest.status === "PUBLISHING") return conflict("This post is already being published by its schedule and cannot be rescheduled");
    if (latest.status !== "SCHEDULED") return conflict(`This schedule has already ended (${latest.status.toLowerCase()}) and cannot be rescheduled`);
    const version = Number(body.version);
    if (version !== latest.version) return conflict("The schedule was changed by someone else; reload it and try again");
    const local = body.scheduled_for_local as string;
    if (!LOCAL_TIME_PATTERN_RE.test(local)) return serviceInvalid("scheduled_for_local must be formatted YYYY-MM-DDTHH:MM");
    const tz = (body.time_zone ?? null) as string | null;
    if (tz !== null && !looksLikeIanaZone(tz)) return serviceInvalid("time_zone must be a real IANA timezone name");
    Object.assign(latest, {
      time_zone: tz ?? latest.time_zone,
      scheduled_for_local: local,
      scheduled_for: `${local}:00Z`,
      version: latest.version + 1,
    });
    return { status: 200, body: success(presentSchedule(latest), "Schedule updated") };
  }

  protected cancelSchedule(postId: string): ModelResponse {
    const post = this.find(this.posts, postId);
    if (!post) return notFound("Generated post not found");
    const latest = this.latestScheduleForPost(postId);
    if (!latest) return notFound(GmbBackendModel.NO_SCHEDULE);
    if (latest.status === "PUBLISHING") return conflict("This post is already being published by its schedule and cannot be cancelled");
    if (latest.status !== "SCHEDULED") return conflict(`This schedule has already ended (${latest.status.toLowerCase()}) and cannot be cancelled`);
    Object.assign(latest, { status: "CANCELLED", cancelled_at: NOW });
    return { status: 200, body: success(presentSchedule(latest), "Schedule cancelled") };
  }

  /* ------------------------------------------------------------------ GMB-10G: recurring post series */

  private static readonly NO_SERIES = "Post series not found";
  private static readonly PAUSE_MESSAGES: Record<string, string> = {
    OWNER: "This series is paused.",
    LOCATION_CONTENT_EXPIRED: "This series is paused because this location's Google content has expired.",
    LOCATION_DISABLED: "This series is paused because this location is disabled.",
    ACCOUNT_DISCONNECTED: "This series is paused because the Google account is disconnected.",
    CONSECUTIVE_FAILURES: "This series is paused after too many consecutive failures.",
    NO_APPROVALS: "This series is paused because drafts have not been approved in time.",
  };

  private presentSeries(row: MockSeries): Record<string, unknown> {
    return { ...row };
  }

  protected createSeries(locationId: string, body: Record<string, unknown>): ModelResponse {
    if (!this.location(locationId)) return notFound("Google Business Profile location not found");
    const frequency = body.frequency_unit as "DAY" | "WEEK";
    const weekdays = (body.weekdays ?? []) as string[];
    if (frequency === "WEEK" && weekdays.length === 0) return serviceInvalid("weekdays is required (at least one) when frequency_unit is WEEK");
    if (!HHMM_RE.test(body.local_time as string)) return serviceInvalid("local_time must be formatted HH:MM (24-hour)");
    const tz = (body.time_zone ?? null) as string | null;
    if (tz !== null && !looksLikeIanaZone(tz)) return serviceInvalid("time_zone must be a real IANA timezone name");
    const zone = tz ?? this.contexts[locationId]?.time_zone ?? null;
    if (!zone) return serviceInvalid("time_zone is required: no default timezone is set for this location");
    const template = (body.template ?? {}) as Record<string, unknown>;
    const topicMode = (template.topic_mode ?? "AUTO") as "AUTO" | "MANUAL";
    if (topicMode === "MANUAL" && !(typeof template.topic === "string" && template.topic.trim())) return serviceInvalid("topic is required when topic_mode is MANUAL");
    if (topicMode === "AUTO" && template.topic != null) return serviceInvalid("topic is only allowed when topic_mode is MANUAL (AUTO rotates services)");
    const ctaBad = ctaProblem((template.cta_action_type ?? null) as string | null, (template.cta_url ?? null) as string | null);
    if (ctaBad) return serviceInvalid(`Invalid structured CTA (${ctaBad})`);
    const row = this.seedSeries({
      id: this.nextId("series"),
      gmb_location_id: locationId,
      frequency_unit: frequency,
      interval: Number(body.interval),
      weekdays,
      local_time: body.local_time as string,
      time_zone: zone as string,
      start_date: body.start_date as string,
      end_date: (body.end_date ?? null) as string | null,
      max_occurrences: (body.max_occurrences ?? null) as number | null,
      template: {
        topic_mode: topicMode,
        topic: (template.topic ?? null) as string | null,
        details: (template.details ?? null) as string | null,
        cta_text: (template.cta_text ?? null) as string | null,
        cta_action_type: (template.cta_action_type ?? null) as string | null,
        cta_url: (template.cta_url ?? null) as string | null,
      },
    });
    return { status: 200, body: success(this.presentSeries(row), "Post series created") };
  }

  private listSeries(locationId: string, q: URLSearchParams): ModelResponse {
    const p = this.pageParams(q);
    if ("status" in p) return p;
    if (!this.location(locationId)) return notFound("Google Business Profile location not found");
    const all = this.series.filter((s) => s.gmb_location_id === locationId).sort((a, b) => b.created_at.localeCompare(a.created_at));
    return { status: 200, body: paged(all.slice((p.page - 1) * p.size, p.page * p.size).map((s) => this.presentSeries(s)), p.page, p.size, all.length) };
  }

  private getSeries(seriesId: string): ModelResponse {
    const row = this.find(this.series, seriesId);
    return row ? { status: 200, body: success(this.presentSeries(row)) } : notFound(GmbBackendModel.NO_SERIES);
  }

  protected updateSeries(seriesId: string, body: Record<string, unknown>): ModelResponse {
    const row = this.find(this.series, seriesId);
    if (!row) return notFound(GmbBackendModel.NO_SERIES);
    if (row.status !== "ACTIVE") return conflict(`Only an active series can be edited (this one is ${row.status.toLowerCase()})`);
    const version = Number(body.version);
    if (version !== row.version) return conflict("The series was changed by someone else; reload it and try again");
    if ("local_time" in body && body.local_time !== undefined && !HHMM_RE.test(body.local_time as string)) return serviceInvalid("local_time must be formatted HH:MM (24-hour)");
    if ("time_zone" in body && body.time_zone !== null && body.time_zone !== undefined && !looksLikeIanaZone(body.time_zone as string)) return serviceInvalid("time_zone must be a real IANA timezone name");
    for (const key of ["frequency_unit", "interval", "weekdays", "local_time", "time_zone", "end_date", "max_occurrences"] as const) {
      if (key in body && body[key] !== undefined) (row as unknown as Record<string, unknown>)[key] = body[key];
    }
    if (body.template !== undefined && body.template !== null) {
      const patch = body.template as Record<string, unknown>;
      row.template = { ...row.template, ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) } as MockSeriesTemplate;
    }
    row.version += 1;
    row.pattern_version += ["frequency_unit", "interval", "weekdays", "local_time", "time_zone"].some((k) => k in body && body[k] !== undefined) ? 1 : 0;
    row.updated_at = NOW;
    return { status: 200, body: success(this.presentSeries(row), "Post series updated") };
  }

  protected pauseSeries(seriesId: string): ModelResponse {
    const row = this.find(this.series, seriesId);
    if (!row) return notFound(GmbBackendModel.NO_SERIES);
    if (row.status !== "ACTIVE") return conflict(`A ${row.status.toLowerCase()} series cannot be paused`);
    Object.assign(row, { status: "PAUSED", paused_reason: "OWNER", paused_at: NOW, updated_at: NOW });
    return { status: 200, body: success(this.presentSeries(row), "Post series paused") };
  }

  protected resumeSeries(seriesId: string): ModelResponse {
    const row = this.find(this.series, seriesId);
    if (!row) return notFound(GmbBackendModel.NO_SERIES);
    if (row.status !== "PAUSED") return conflict(`A ${row.status.toLowerCase()} series cannot be resumed; create a new series`);
    Object.assign(row, { status: "ACTIVE", paused_reason: null, paused_at: null, consecutive_failures: 0, consecutive_unapproved: 0, updated_at: NOW });
    return { status: 200, body: success(this.presentSeries(row), "Post series resumed") };
  }

  protected cancelSeries(seriesId: string): ModelResponse {
    const row = this.find(this.series, seriesId);
    if (!row) return notFound(GmbBackendModel.NO_SERIES);
    if (row.status === "COMPLETED") return conflict("A completed series cannot be cancelled");
    if (row.status === "CANCELLED") return { status: 200, body: success(this.presentSeries(row), "Post series cancelled") };
    Object.assign(row, { status: "CANCELLED", cancelled_at: NOW, updated_at: NOW });
    return { status: 200, body: success(this.presentSeries(row), "Post series cancelled") };
  }

  private listOccurrences(seriesId: string, q: URLSearchParams): ModelResponse {
    const p = this.pageParams(q);
    if ("status" in p) return p;
    if (!this.find(this.series, seriesId)) return notFound(GmbBackendModel.NO_SERIES);
    const statusFilter = q.get("status");
    let all = this.occurrences.filter((o) => o.series_id === seriesId);
    if (statusFilter) all = all.filter((o) => o.status === statusFilter);
    all = all.sort((a, b) => b.occurrence_date.localeCompare(a.occurrence_date));
    return { status: 200, body: paged(all.slice((p.page - 1) * p.size, p.page * p.size).map((o) => presentOccurrence(o)), p.page, p.size, all.length) };
  }

  protected skipOccurrence(seriesId: string, occurrenceId: string): ModelResponse {
    if (!this.find(this.series, seriesId)) return notFound(GmbBackendModel.NO_SERIES);
    const occ = this.occurrences.find((o) => o.id === occurrenceId && o.series_id === seriesId);
    if (!occ) return notFound("Occurrence not found");
    if (occ.status === "PUBLISHING") return conflict("This occurrence is being published right now and cannot be skipped");
    if (occ.status === "PUBLISHED") return conflict("This occurrence has already been published");
    if (!["PENDING_GENERATION", "GENERATING", "AWAITING_APPROVAL", "SCHEDULED"].includes(occ.status)) {
      return conflict(`This occurrence has already ended (${occ.status.toLowerCase()}) and cannot be skipped`);
    }
    Object.assign(occ, { status: "SKIPPED", failure_reason: "OWNER_SKIPPED", updated_at: NOW });
    return { status: 200, body: success(presentOccurrence(occ), "Occurrence skipped") };
  }

  /* --------------------------------------------------------------------------- GMB-10D.2: owner logo */

  /**
   * The real endpoint is `multipart/form-data`; this mock does not parse the multipart body (no image
   * bytes are meaningfully "validated" by a test double with no real image decoder) — it only proves the
   * frontend's own contract: the field name is `file`, the route/verb/rate-limit-scope are right, and
   * the response is the FULL context with `has_logo` flipped, never a URL. See `looksLikeIanaZone`'s own
   * comment for the same "structural, not exhaustive" mock-fidelity tradeoff.
   */
  protected uploadLogo(locationId: string): ModelResponse {
    if (!this.location(locationId)) return notFound("Google Business Profile location not found");
    const next = { ...(this.contexts[locationId] ?? this.emptyContext(locationId)), logo_object_key: `logo-${locationId}.png`, updated_at: NOW };
    this.contexts[locationId] = next;
    return { status: 200, body: success(this.presentContext(next), "Logo updated") };
  }

  protected deleteLogo(locationId: string): ModelResponse {
    if (!this.location(locationId)) return notFound("Google Business Profile location not found");
    const existing = this.contexts[locationId];
    if (!existing) return { status: 200, body: success(null, "Logo removed") };
    const next = { ...existing, logo_object_key: null, updated_at: NOW };
    this.contexts[locationId] = next;
    return { status: 200, body: success(this.presentContext(next), "Logo removed") };
  }
}

/** `GmbReviewResponse._hide_anonymous_reviewer_photo` (GMB-9A): an anonymous reviewer's photo is never served. */
function presentReview(r: MockReview): MockReview {
  return r.reviewer_anonymous === true && r.reviewer_profile_photo_url !== null ? { ...r, reviewer_profile_photo_url: null } : r;
}

/**
 * GMB-10F/10G: a deliberately SIMPLE stand-in for `app/services/schedule_time.py::utc_offset_at` — this
 * mock has no real tz database (see `looksLikeIanaZone`'s own comment), so instead of resolving the
 * offset from `time_zone` the way the real backend does, it derives it directly from the two instants
 * every schedule/occurrence row already carries: the UTC execution instant and the naive local wall
 * time, both seeded/computed consistently by this mock's own handlers. Never claims real DST-transition
 * resolution (`dst_adjusted` is a plain seeded/handler-set field here, not derived from this math).
 */
function computeUtcOffset(scheduledForUtc: string, scheduledForLocal: string): string {
  const utcMs = Date.parse(scheduledForUtc);
  const localMs = Date.parse(`${scheduledForLocal}:00Z`);
  const diffMinutes = Math.round((localMs - utcMs) / 60_000);
  const sign = diffMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(diffMinutes);
  return `${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}
function presentSchedule(row: MockSchedule): Record<string, unknown> {
  return { ...row, utc_offset: computeUtcOffset(row.scheduled_for, row.scheduled_for_local) };
}
function presentOccurrence(row: MockOccurrence): Record<string, unknown> {
  return { ...row, utc_offset: computeUtcOffset(row.scheduled_for, row.scheduled_local) };
}

/** The ONLY host an E2E build may address (`NEXT_PUBLIC_GMB_API_URL`, see ci.yml / playwright.config.ts). */
export const EXPECTED_GMB_ORIGIN = "https://gmb-api.ci.invalid";

/** The CTA rules of contract §10 (what the frontend may send) — stricter than the backend's own prefix check. */
function ctaProblem(type: string | null, url: string | null): string | null {
  if (type === null) return url !== null ? "cta_url sent without a cta_action_type" : null;
  if (!CTA_TYPES.includes(type)) return `unknown cta_action_type ${type}`;
  if (type === "CALL") return url !== null ? "CALL must not carry a cta_url" : null;
  if (!url) return `${type} requires a cta_url`;
  if (!/^https?:\/\/\S+$/.test(url)) return "cta_url must be an http(s) URL without whitespace";
  return null;
}
