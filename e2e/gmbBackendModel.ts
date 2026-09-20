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

export const BACKEND_COMMIT = "cb7f72993b5d29f6b0a0aa16c6d330b67dd8e9f2";
/** GMB-I1-PHASE-2 ("gmb - harden review sync pending"): the review-sync-specific behavior below
 * (`queueSync`'s eligibility gate + queue-time PENDING, `markQueued`) represents THIS later commit —
 * everything else in this model is still accurate to `BACKEND_COMMIT` above (confirmed by the
 * GMB-HARDEN-2A/2C delta audits: no other GMB-relevant backend change landed between the two). */
export const SYNC_CONTRACT_COMMIT = "025804834038a858c702a1fe58d37e616e276d02";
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
  | { kind: "list_str"; itemMax?: number };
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
    }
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
};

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
  automations: Record<string, { gmb_location_id: string; status: string; auto_reply_min_rating: number; auto_reply_max_rating: number }> = {};
  reviews: MockReview[] = [];
  replies: Record<string, MockReply> = {};
  posts: MockPost[] = [];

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
      ...over,
    };
    this.posts.push(post);
    return post;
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
      R("updateAutomationSettings", "PUT", `${P}/locations/${ID}/automation`, { body: "required", schema: SCHEMAS.automation, handler: (c) => this.putAutomation(c.params[0], c.body) }),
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
    return { gmb_location_id: locationId, business_name: null, category: null, description: null, brand_tone: null, language: "en", brand_instructions: null, forbidden_topics: null, preferred_phrases: null, sign_off: null, escalation_contact: null, created_by_admin_id: null };
  }
  private getContext(locationId: string): ModelResponse {
    if (!this.location(locationId)) return notFound(GmbBackendModel.NO_LOCATION);
    return { status: 200, body: success(this.contexts[locationId] ?? null) };
  }
  /** `exclude_unset` partial merge. `language: null` → the persisted default "en" (cb7f729); other nulls clear. */
  protected putContext(locationId: string, body: Record<string, unknown>): ModelResponse {
    if (!this.location(locationId)) return notFound(GmbBackendModel.NO_LOCATION);
    const next: Record<string, unknown> = { ...(this.contexts[locationId] ?? this.emptyContext(locationId)) };
    for (const [key, value] of Object.entries(body)) next[key] = key === "language" && value === null ? "en" : value;
    next.updated_at = NOW;
    this.contexts[locationId] = next;
    return { status: 200, body: success(next, "Business context saved") };
  }

  private getAutomation(locationId: string): ModelResponse {
    if (!this.location(locationId)) return notFound(GmbBackendModel.NO_LOCATION);
    return { status: 200, body: success((this.automations[locationId] ??= this.defaultAutomation(locationId))) };
  }
  private defaultAutomation(locationId: string) {
    return { gmb_location_id: locationId, status: "AUTOMATION_ENABLED", auto_reply_min_rating: 3, auto_reply_max_rating: 5 };
  }
  /** Full replacement with the SERVER'S defaults for anything omitted. */
  private putAutomation(locationId: string, body: Record<string, unknown>): ModelResponse {
    if (!this.location(locationId)) return notFound(GmbBackendModel.NO_LOCATION);
    const status = String(body.status ?? "AUTOMATION_ENABLED");
    const min = Number(body.auto_reply_min_rating ?? 3);
    const max = Number(body.auto_reply_max_rating ?? 5);
    if (min < 1 || min > 5 || max < 1 || max > 5) return serviceInvalid("auto_reply_min_rating/auto_reply_max_rating must be between 1 and 5");
    if (min > max) return serviceInvalid("auto_reply_min_rating must be <= auto_reply_max_rating");
    this.automations[locationId] = { gmb_location_id: locationId, status, auto_reply_min_rating: min, auto_reply_max_rating: max };
    return { status: 200, body: success(this.automations[locationId], "Automation settings saved") };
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
    return { status: 200, body: paged(all.slice((p.page - 1) * p.size, p.page * p.size).map(presentReview), p.page, p.size, all.length) };
  }
  private getReview(reviewId: string): ModelResponse {
    const rev = this.find(this.reviews, reviewId);
    return rev ? { status: 200, body: success(presentReview(rev)) } : notFound("Review not found");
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
  private newDraft(review: MockReview, attempt: number): MockReply {
    const text = `Thank you, ${review.reviewer_display_name ?? "friend"}! We loved having you (draft ${attempt}).`;
    return { attempt, reply_text: text, char_count: chars(text), provider: "template", model: null, created_at: NOW, workflow_status: "GENERATED", edited_at: null, approved_text: null, approved_at: null, published_at: null, publish_error: null };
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
  /** `approve()` has NO state guard at cb7f729: any state with a draft is accepted. */
  protected approveReply(reviewId: string): ModelResponse {
    const r = this.replyOf(reviewId);
    if ("status" in r) return r;
    if (!r.reply) return notFound("No reply draft exists for this review");
    Object.assign(r.reply, { workflow_status: "APPROVED", approved_text: r.reply.reply_text, approved_at: NOW });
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
      return conflict("Google already has a different reply for this review. Edit and re-approve to publish a new one.");
    }
    if (outcome === "fail" || outcome === "unknown") {
      const error = "Google did not confirm the reply as submitted (reviewReplyState='REJECTED')";
      Object.assign(reply, { workflow_status: "PUBLISH_FAILED", publish_error: error });
      return externalFailure(`Publishing the reply failed: ${error}`);
    }
    Object.assign(reply, { workflow_status: "PUBLISHED", published_at: "2026-09-20T11:00:00+00:00", publish_error: null });
    review.google_reply_comment = reply.approved_text;
    review.google_reply_state = "APPROVED";
    return { status: 200, body: this.replyEnvelope(reply) };
  }

  /* ---------------------------------------------------------------------------------- posts */

  private listPosts(locationId: string, q: URLSearchParams): ModelResponse {
    const p = this.pageParams(q);
    if ("status" in p) return p;
    if (!this.location(locationId)) return notFound(GmbBackendModel.NO_LOCATION);
    const all = this.posts.filter((x) => x.gmb_location_id === locationId).sort((a, b) => b.created_at.localeCompare(a.created_at));
    return { status: 200, body: paged(all.slice((p.page - 1) * p.size, p.page * p.size), p.page, p.size, all.length) };
  }
  private getPost(postId: string): ModelResponse {
    const post = this.find(this.posts, postId);
    return post ? { status: 200, body: success(post) } : notFound("Generated post not found");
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
    Object.assign(post, { edited_title: title, edited_body: text, edited_cta_text: ctaText, edited_cta_action_type: type, edited_cta_url: url, workflow_status: "EDITED", edited_at: NOW });
    return { status: 200, body: success(post) };
  }
  /** `approve()` has NO state guard at cb7f729 (not even for PUBLISH_UNKNOWN). */
  protected approvePost(postId: string): ModelResponse {
    const post = this.find(this.posts, postId);
    if (!post) return notFound("Generated post not found");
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
    return { status: 200, body: success(post) };
  }
  private publishPost(postId: string): ModelResponse {
    const post = this.find(this.posts, postId);
    if (!post) return notFound("Generated post not found");
    const status = post.workflow_status ?? "";
    if (!["APPROVED", "PUBLISHED", "PUBLISH_FAILED"].includes(status)) {
      if (status === "PUBLISH_UNKNOWN") {
        return conflict("This post's previous publish outcome could not be confirmed and requires manual verification (check Google Business Profile directly) before it can be edited and republished — it cannot be retried automatically");
      }
      return conflict("This post must be approved before it can be published");
    }
    if (status === "PUBLISHED") return { status: 200, body: success(post) };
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
    return { status: 200, body: success(post) };
  }
}

/** `GmbReviewResponse._hide_anonymous_reviewer_photo` (GMB-9A): an anonymous reviewer's photo is never served. */
function presentReview(r: MockReview): MockReview {
  return r.reviewer_anonymous === true && r.reviewer_profile_photo_url !== null ? { ...r, reviewer_profile_photo_url: null } : r;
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
