/**
 * Hand-written DTOs for `gmb-service` (Google Business Profile review-reply + Local Post
 * automation), transcribed from the authoritative contract at
 * `products/sendlo-backend/sendlo/docs/GMB_FRONTEND_INTEGRATION.md`.
 *
 * Self-contained — no cross-import from `types/review.ts`, matching the existing
 * per-module convention (see `src/api/review.ts`'s own header comment).
 *
 * Defined so far: accounts/locations (Checkpoint 1-2), business context / automation settings
 * (Checkpoint 3), reviews + the AI reply workflow (Checkpoint 4), Local Posts + the structured CTA
 * (Checkpoint 5), GMB-9G: review media/reviewer photo (backend GMB-9A), reply provenance (GMB-9C),
 * and explicit automation consent + `reply_mode` (GMB-9D); and GMB-9I: the four GMB-9H backend
 * additions — `current_consent_text_version`, the list/detail `reply` summary
 * (`GmbReviewReplySummary`), `hold_reason`, and `revoked_by_user_id`. `origin`/`approved_by` are
 * plain strings on the wire (the backend's own enum may grow), typed here as a closed union of the
 * two values that exist today — an unrecognised value still round-trips through `string`-compatible
 * code paths, but rendering helpers fall back to the raw value rather than throwing.
 *
 * GMB-10H-1: the data-layer-only additions for GMB-10D (AI thumbnail), 10E (media publication), 10F
 * (one-time post scheduling) and 10G (recurring post series) — `image_status`/`image_url`/
 * `google_media_status` on `GmbPost`, the new `GmbPostSchedule`/`GmbPostSeries`/
 * `GmbPostSeriesOccurrence` families, and `time_zone`/`has_logo` on business context. No UI consumes
 * these yet (see GMB-10H-1's own scope boundary) — this phase is types/API/cache only.
 */

/* ------------------------------------------------------------------------- OAuth / accounts */

export type GmbConnectPlatform = "web" | "ios" | "android";

export interface GmbConnectRequest {
  platform?: GmbConnectPlatform;
}

export interface GmbConnectResponse {
  authorization_url: string;
}

/** The `reason` query param on the `/gmb/callback` redirect's `?gmb=failed&reason=...` — the five
 * documented values, contract §3. */
export type GmbConnectFailReason =
  | "denied"
  | "oauth_error"
  | "invalid_state"
  | "gmb_already_connected"
  | "token_exchange_failed";

export interface GmbAccount {
  id: string;
  google_user_id: string;
  email: string | null;
  connected: boolean;
  /** Informational only — token refresh is entirely server-side, never gate UI on this. */
  token_expires_at: string | null;
  created_at: string;
}

/* ---------------------------------------------------------------------------- Locations */

export type GmbProfileSyncStatus = "PENDING" | "OK" | "FAILED" | "EXPIRED";
export type GmbReviewSyncStatus = "PENDING" | "OK" | "PARTIAL" | "FAILED";

export interface GmbLocation {
  id: string;
  gmb_account_id: string;
  /** Internal Google resource path — null once Content retention expires (contract §15). */
  google_location_resource: string | null;
  display_name: string | null;
  address: string | null;
  /** Tri-state: null = "not yet determined" — treat identically to false for any "can this
   * location act" gating. Never treat null as verified. */
  is_verified: boolean | null;
  /** Sendlo's own selection state — never expires, survives Content retention. */
  enabled: boolean;
  last_synced_at: string | null;
  created_at: string;
  phone_number: string | null;
  website_uri: string | null;
  primary_category_name: string | null;
  /** Google's raw `regularHours.periods` structure, not flattened. */
  regular_hours: Record<string, unknown> | null;
  /** Plain string — Google's own growing enum (e.g. "OPEN", "CLOSED_PERMANENTLY",
   * "CLOSED_TEMPORARILY"). Never assume a closed set; never write an exhaustive switch on this. */
  business_status: string | null;
  place_id: string | null;
  /** Only updates on a *successful* profile sync. */
  last_profile_synced_at: string | null;
  profile_sync_status: GmbProfileSyncStatus;
  /** Sanitized message, never raw Google response/token. */
  profile_sync_error: string | null;
  review_sync_status: GmbReviewSyncStatus;
  last_review_sync_at: string | null;
  /** When the worker will next attempt a sync — not a promise reviews will change. */
  next_review_sync_at: string | null;
  last_review_sync_error: string | null;
}

/* ------------------------------------------------------------------- Business context (§5, §6) */

export interface GmbBusinessContext {
  gmb_location_id: string;
  business_name: string | null;
  category: string | null;
  description: string | null;
  brand_tone: string | null;
  /** Never null in a response — the server defaults it to "en". */
  language: string;
  brand_instructions: string | null;
  forbidden_topics: string[] | null;
  preferred_phrases: string[] | null;
  sign_off: string | null;
  escalation_contact: string | null;
  /** Always null in the current backend phase (contract §6) — nothing is built around it. */
  created_by_admin_id: string | null;
  updated_at: string;
  /** GMB-10F (additive): the owner's default IANA timezone for this location (e.g. "Asia/Kolkata"), or
   * `null` if never set. The default for new one-time schedules and new recurring series — never
   * inferred from the address, an offset, or the browser's own timezone. Existing schedules/series keep
   * whatever zone they were created under even if this later changes. */
  time_zone: string | null;
  /** GMB-10D.2 (additive): whether this location has an owner logo. The raw logo is NEVER served — no
   * URL exists for it anywhere in this API, by design (private bucket; used server-side only, to
   * watermark generated post thumbnails). Never invent a `logo_url`/`logo_object_key` field — the
   * backend deliberately excludes both from every response. */
  has_logo: boolean;
  /** GMB-12G-4 (additive, read-only): what Sendlo's local processing did with the logo (`null` when there is
   * no logo, or for a logo uploaded before processing existed — it is prepared on its first post image).
   * Show it only through `logoStatusCopy` (`src/lib/gmbLogo.ts`); never render the raw value. The logo image
   * itself is only ever fetched through `gmb.getLocationLogo` (authenticated, private) — never a URL. */
  logo_processing_status?: GmbLogoProcessingStatus | null;
}

/** GMB-12G-2/12G-4: the result of the logo's local processing. */
export type GmbLogoProcessingStatus = "TRANSPARENT_ORIGINAL" | "BACKGROUND_REMOVED" | "BACKGROUND_KEPT" | "FAILED";

/**
 * `PUT /gmb/locations/{id}/context` is the ONE partial-merge write in this API (contract §5):
 *   - a key that is OMITTED (or `undefined`, which JSON drops) leaves the server value unchanged;
 *   - a key sent as `null` CLEARS that field.
 * Every property is therefore deliberately optional AND nullable — the two mean different things.
 */
export interface GmbBusinessContextInput {
  business_name?: string | null;
  category?: string | null;
  description?: string | null;
  brand_tone?: string | null;
  language?: string | null;
  brand_instructions?: string | null;
  forbidden_topics?: string[] | null;
  preferred_phrases?: string[] | null;
  sign_off?: string | null;
  escalation_contact?: string | null;
  /** GMB-10F (additive): omitted leaves the stored zone unchanged; `null` clears it. Only a real IANA
   * tz-database name is accepted (the backend 422s anything else) — never an offset or abbreviation. */
  time_zone?: string | null;
}

/* --------------------------------------------------------------- Automation settings (§5, §6) */

export type GmbAutomationStatus = "AUTOMATION_ENABLED" | "AUTOMATION_DISABLED";

/**
 * GMB-9D: the explicit, three-way automation authorization state — entirely separate from the
 * legacy `status` kill switch above (both exist; `reply_mode` is the one that actually governs
 * unattended generation/publishing).
 *
 *   - `DISABLED` — automation never runs for this location.
 *   - `APPROVAL_REQUIRED` — the default. AI may draft a reply (the existing manual flow already does
 *     this), but nothing is ever auto-approved or auto-published.
 *   - `AUTO_4_5` — 4-5★ reviews (with or without written text) may be automatically generated,
 *     approved and published, ONLY while an ACTIVE consent grant also exists (see
 *     `GmbAutomationConsent` below) — `reply_mode` alone is never sufficient. 1-3★ reviews are still
 *     only ever generated as a suggestion for owner review, never auto-published, regardless of
 *     `reply_mode`.
 */
export type GmbReplyMode = "DISABLED" | "APPROVAL_REQUIRED" | "AUTO_4_5";

/**
 * GMB-9D: one explicit consent grant (or, once revoked, its historical record) for one location.
 * Safe metadata only — never a secret. `mode`/`min_rating` are deliberately not part of this
 * response (the only mode a consent can have today is implied by its existence at all).
 */
export interface GmbAutomationConsent {
  granted_at: string;
  granted_by_user_id: string;
  /** When this grant actually takes effect — today always equal to `granted_at`, but checked
   * independently server-side, so treat it as the authoritative "is this live yet" instant. */
  effective_from: string;
  /** `null` means "not revoked" (or never granted at all, when this whole object is itself `null`). */
  revoked_at: string | null;
  /** GMB-9H: symmetric with `granted_by_user_id` above — `null` until revoked, then the id of
   * whoever revoked it (always the same single owner under this product's current single-owner-
   * per-location model; this field does not imply or enable multi-user collaboration). Never confuse
   * this with `granted_by_user_id` — one records who turned automation ON, the other who turned it
   * back OFF, and they can legitimately be the same person. */
  revoked_by_user_id: string | null;
  /** The exact consent-text version THIS grant acknowledged, frozen at grant time — a HISTORICAL
   * record that never changes afterward, even once the backend's live required version moves on.
   * Distinct from `GmbAutomationSettings.current_consent_text_version` (the LIVE value a NEW grant
   * must match right now) — the two coincide only for a grant that happened to use the
   * still-current version. Never use this field as "the version to submit for a new grant." */
  consent_text_version: string;
}

export interface GmbAutomationSettings {
  gmb_location_id: string;
  status: GmbAutomationStatus;
  auto_reply_min_rating: number;
  auto_reply_max_rating: number;
  /** GMB-9D: never inferred from `status` or anything else — always the row's own persisted value. */
  reply_mode: GmbReplyMode;
  /** GMB-9D: the location's CURRENT (unrevoked) consent, or its most recently revoked one if none is
   * active, or `null` if consent was never granted at all. */
  automation_consent: GmbAutomationConsent | null;
  /** GMB-9H: the CURRENTLY REQUIRED consent-text version — always the backend's live constant,
   * present on every response whether or not any consent has ever been granted for this location.
   * THIS is the value a grant request must submit (see `grantAutomationConsent`) — never a
   * frontend-held literal, and never `automation_consent.consent_text_version` (that one is frozen
   * history, not the current requirement; see that field's own docstring for the full distinction). */
  current_consent_text_version: string;
}

/**
 * `PUT /gmb/locations/{id}/automation` is FULL REPLACEMENT with server defaults (contract §5): a bare
 * `{}` silently resets status to AUTOMATION_ENABLED and the range to 3–5. So every field is required
 * here — deliberately not `Partial<>` — and a caller must always send the complete intended state.
 *
 * GMB-9D: this request type deliberately has NO `reply_mode` field — the backend rejects one with a
 * 422 (`extra: "forbid"`) if sent. `AUTO_4_5` is reachable ONLY through the dedicated consent
 * endpoints below (`grantAutomationConsent`/`revokeAutomationConsent`), never through this PUT.
 */
export interface GmbAutomationSettingsInput {
  status: GmbAutomationStatus;
  auto_reply_min_rating: number;
  auto_reply_max_rating: number;
}

/** `POST /gmb/locations/{id}/automation/consent` request body — see `GMB_CONSENT_TEXT_VERSION`. */
export interface GrantAutomationConsentInput {
  consent_text_version: string;
}

/* ------------------------------------------- GMB-12H-2: recurring-series post auto-approval */

/** The location's requested post mode. Entirely separate from the reply automation above. */
export type GmbPostAutomationMode = "APPROVAL_REQUIRED" | "AUTO_SERIES";

/** A post-automation consent row exactly as returned — safe metadata only. */
export interface GmbPostAutomationConsent {
  granted_at: string;
  granted_by_user_id: string;
  consent_text_version: string;
  revoked_at: string | null;
  revoked_by_user_id: string | null;
}

/**
 * `GET/PUT /gmb/locations/{id}/automation/posts` and the post consent grant/revoke responses.
 * `effective_post_mode` is the ONLY signal that automation actually applies right now — never infer it
 * from `post_mode`, the consent, or anything else client-side. `feature_enabled` is the deployment's
 * availability as reported by the backend.
 */
export interface GmbPostAutomation {
  gmb_location_id: string;
  post_mode: GmbPostAutomationMode;
  effective_post_mode: GmbPostAutomationMode;
  feature_enabled: boolean;
  automation_status: GmbAutomationStatus;
  /** The unrevoked consent (or the one just revoked, in a revoke response), or `null`. */
  post_automation_consent: GmbPostAutomationConsent | null;
  /** The version a grant must acknowledge — always the live backend value. */
  current_post_consent_text_version: string;
}

/** `POST /gmb/locations/{id}/automation/posts/consent` request body. */
export interface GrantPostAutomationConsentInput {
  consent_text_version: string;
}

/** Per-series opt-in. `AUTO` is accepted by the backend only with an active post consent. */
export type GmbPostSeriesApprovalMode = "MANUAL" | "AUTO";

/** Who approved a post's current `approved_*` snapshot. */
export type GmbPostApprovedBy = "OWNER" | "AUTOMATION_RULE";

/* ------------------------------------------------------------------------- Reviews (§6) */

export interface GmbPageMeta {
  page: number;
  page_size: number;
  total: number;
}

/** The API has no `has_next` — page count is derived from `total` / `page_size`. */
export interface GmbPagedResult<T> {
  items: T[];
  meta: GmbPageMeta;
}

/** GMB-9A: one photo/video attached to a review by its author. `thumbnail_url`/`video_url` are
 * Google-hosted URLs of undocumented lifetime — always render with a load-failure fallback, never
 * assume they stay valid. `type === "VIDEO"` iff Google supplied a `video_url`. */
export interface GmbReviewMediaItem {
  type: "IMAGE" | "VIDEO";
  thumbnail_url: string;
  video_url: string | null;
  label: string | null;
}

/**
 * GMB-9H: a SUMMARY of the review's CURRENT reply attempt — the exact same `is_current` row (and
 * exact same field semantics) `GmbReply` exposes in full via `GET /gmb/reviews/{id}/reply`, never a
 * second, competing computation of "what is the current reply state." Deliberately excludes
 * `reply_text`/`approved_text` (attempt content, not workflow state — keeps every list response
 * bounded regardless of page size) and `attempt`/`provider`/`model`/`created_at`/`edited_at`/
 * `approved_at` (only available via the full detail endpoint, for a review the owner actually opens).
 */
export interface GmbReviewReplySummary {
  workflow_status: GmbReplyWorkflowStatus | null;
  origin: GmbReplyOrigin | null;
  approved_by: GmbReplyApprovedBy | null;
  published_text: string | null;
  published_at: string | null;
  publish_error: string | null;
  /** GMB-9H: see `GmbReply.hold_reason`'s own docstring for the full persisted-vs-ephemeral
   * distinction — identical semantics here, just attached to the list/detail review row instead of
   * the reply-workflow endpoint. */
  hold_reason: string | null;
}

export interface GmbReview {
  id: string;
  gmb_location_id: string;
  google_review_id: string;
  reviewer_display_name: string | null;
  /** GMB-9A: null for an anonymous reviewer (also true whenever Google supplied none). Never shown
   * alongside an anonymous reviewer's name — the backend already enforces this server-side too. */
  reviewer_profile_photo_url: string | null;
  reviewer_anonymous: boolean | null;
  /** 1–5; null when Google reported STAR_RATING_UNSPECIFIED. */
  star_rating: number | null;
  comment: string | null;
  google_create_time: string;
  google_update_time: string;
  /** Google's own current reply on this review. */
  google_reply_comment: string | null;
  /** Plain string — Google's own growing enum (PENDING/REJECTED/APPROVED/…). Never switch exhaustively. */
  google_reply_state: string | null;
  google_review_reply_url: string | null;
  /** GMB-9A: always present, `[]` when the review has no media. Deleted with the review row at
   * Content-retention expiry — never cached or re-hosted by Sendlo. */
  media: GmbReviewMediaItem[];
  /** Sendlo's own lifecycle marker (currently always "DISCOVERED"). NOT the AI reply workflow status. */
  reply_state: string;
  last_synced_at: string;
  /** GMB-9H: `null` means no reply attempt has ever been generated for this review yet (mirroring
   * `GmbReplyStatus`'s own `status: "none"` case) — present on BOTH the list (`GET
   * /gmb/locations/{id}/reviews`, populated via ONE batched query for the whole page — never one
   * query per row) and the detail (`GET /gmb/reviews/{id}`) response. */
  reply: GmbReviewReplySummary | null;
}

/* ------------------------------------------------------------------ Reply workflow (§6, §7) */

export type GmbReplyWorkflowStatus =
  | "GENERATED"
  | "EDITED"
  | "APPROVED"
  | "PUBLISHED"
  | "PUBLISH_FAILED"
  | "CONFLICT";

/** GMB-9C: who/what created the attempt. `"AUTOMATION"` only appears once GMB-9F's automation
 * worker exists server-side; a legacy/manual reply is always `"OWNER"`. */
export type GmbReplyOrigin = "OWNER" | "AUTOMATION";
/** GMB-9C: who/what approved the CURRENT text. `null` means "never approved" — not "approved by
 * nobody in particular". */
export type GmbReplyApprovedBy = "OWNER" | "AUTOMATION_RULE";

export interface GmbReply {
  attempt: number;
  /** The CURRENT effective draft — the owner's edit if one exists, else the AI output. */
  reply_text: string | null;
  char_count: number | null;
  provider: string | null;
  model: string | null;
  created_at: string;
  workflow_status: GmbReplyWorkflowStatus | null;
  edited_at: string | null;
  /** Frozen snapshot taken at approval. */
  approved_text: string | null;
  approved_at: string | null;
  /** Set only once Google's own state is confirmed to match `approved_text`. */
  published_at: string | null;
  /** Sanitized message, safe to display. */
  publish_error: string | null;
  /** GMB-9C: set once, at generation time, never changed afterward. */
  origin: GmbReplyOrigin | null;
  /** GMB-9C: set only by an approval; frozen alongside `approved_text`/`approved_at`. */
  approved_by: GmbReplyApprovedBy | null;
  /** GMB-9C: the exact text of this attempt's own last CONFIRMED successful publish — survives a
   * later edit/re-approve untouched until the NEXT confirmed publish. Distinct from `approved_text`,
   * which changes on every approval. `null` means this attempt has never been successfully published. */
  published_text: string | null;
  /** GMB-9H: why an AUTOMATION-origin attempt did not (yet, or ever) auto-publish — a closed,
   * sanitized vocabulary (see `holdReasonLabel` in `src/lib/gmbReply.ts` for the values this frontend
   * actually renders labels for). `null` for every manually-created (`origin === "OWNER"`) reply and
   * for a successfully `PUBLISHED` automation reply. NEVER set for a pre-generation hold (nothing to
   * persist onto yet) — only ever reflects a value actually written to this attempt's own row, so its
   * absence does not mean "nothing happened," only "nothing was recorded on this attempt." Never a
   * raw exception or internal diagnostic — always safe to render directly. */
  hold_reason: string | null;
}

/** `status` describes the RESPONSE ("ready" | "none" | "failed"); it is not the workflow status. */
export type GmbReplyResponseStatus = "ready" | "none" | "failed";

export interface GmbReplyStatus {
  status: GmbReplyResponseStatus;
  reply: GmbReply | null;
}

/* -------------------------------------------------------------------- Local Posts (§5, §6, §10) */

export type GmbPostType = "UPDATE" | "OFFER" | "EVENT";

export type GmbPostWorkflowStatus =
  | "GENERATED"
  | "EDITED"
  | "APPROVED"
  | "PUBLISHED"
  | "PUBLISH_FAILED"
  | "PUBLISH_UNKNOWN"
  /** GMB-12H-1: the owner removed the live post from Google. Edit-only (a new version → a new Google post). */
  | "UNPUBLISHED"
  /** POST-MGMT-2: the owner set an unpublished post aside. The row is kept; Restore returns it to review. */
  | "DISCARDED";

/** Exactly six values. The deprecated GET_OFFER is deliberately absent (it 422s). */
export type GmbCtaActionType = "BOOK" | "ORDER" | "SHOP" | "LEARN_MORE" | "SIGN_UP" | "CALL";

/** POST-MGMT-1: the owner-facing views of `GET /gmb/locations/{id}/posts?status=`. Any view lists only
 * usable posts (a failed, text-less generation attempt never appears); the backend decides membership:
 * drafts = GENERATED/EDITED, pending = APPROVED (approved, waiting or scheduled to publish), published =
 * publication HISTORY (POST-MGMT-3: any post with a confirmed, not-removed publication — including one the
 * owner edited afterwards, so it can also be in drafts/pending/attention; newest publication first), attention = PUBLISH_FAILED/PUBLISH_UNKNOWN, removed = UNPUBLISHED,
 * discarded = DISCARDED (POST-MGMT-2; "all" excludes discarded posts). */
export type GmbPostListView = "all" | "drafts" | "pending" | "published" | "attention" | "removed" | "discarded";
export const GMB_POST_LIST_VIEWS: GmbPostListView[] = ["all", "drafts", "pending", "published", "attention", "removed", "discarded"];

export interface GmbPost {
  id: string;
  gmb_location_id: string;
  post_type: GmbPostType;
  /** POST-MGMT-1 (additive): the AI generation outcome. A FAILED attempt has no text and no workflow state. */
  status?: "SUCCEEDED" | "FAILED";
  /** ORIGINAL AI output — never mutated by edit/approve. */
  title: string | null;
  body: string | null;
  cta_text: string | null;
  provider: string | null;
  model: string | null;
  created_at: string;
  workflow_status: GmbPostWorkflowStatus | null;
  /** The owner's edit, or null if never edited. Editors prefill from these, else the originals. */
  edited_title: string | null;
  edited_body: string | null;
  edited_cta_text: string | null;
  edited_at: string | null;
  /** Frozen at approval. Never an editor source. */
  approved_title: string | null;
  approved_body: string | null;
  approved_cta_text: string | null;
  approved_at: string | null;
  published_at: string | null;
  /** Sanitized message, safe to display. */
  publish_error: string | null;
  /** Structured CTA (owner input only — never AI-generated, never inferred from cta_text). */
  edited_cta_action_type: GmbCtaActionType | null;
  edited_cta_url: string | null;
  approved_cta_action_type: GmbCtaActionType | null;
  approved_cta_url: string | null;
  // `google_post_resource_id` is deliberately NOT part of the API response.

  /** GMB-10D (additive, read-only): lifecycle of this attempt's AI-generated thumbnail. `null` means no
   * image was ever considered for this post (image generation off, or the post predates GMB-10D) — NOT
   * the same as `SKIPPED` (a deliberate, considered decision not to generate one). */
  image_status: GmbPostImageStatus | null;
  /** GMB-10D (additive, read-only, computed): the public URL of the stored thumbnail, present ONLY when
   * `image_status === "SUCCEEDED"`. The storage key itself is never exposed by this API at all — never
   * derive or guess one client-side. */
  image_url: string | null;
  /** GMB-10E (additive, read-only): what happened to the thumbnail at Google publication time. `null`
   * until a publish outcome is recorded. A `TEXT_ONLY_*` value is a deliberate, informational outcome —
   * NOT necessarily a rejection or a failure; never present it as "Google rejected the post" without
   * checking `workflow_status`/`publish_error` too. */
  google_media_status: GmbGoogleMediaStatus | null;

  /** GMB-10F (additive, read-only): this post's most recent one-time schedule. `null` for a post that
   * was never scheduled, and also once its latest schedule is CANCELLED (an already-cancelled schedule
   * is not surfaced here — the response that cancelled it already told the caller). Filled by the route
   * layer on every read, never a database column. */
  schedule: GmbPostSchedule | null;
  /** GMB-10G (additive, read-only): the recurring-series slot this post was generated for, or `null` for
   * an ordinary (non-recurring) post. */
  series: GmbPostSeriesRef | null;

  /** GMB-12H-1 (additive, read-only): last confirmed in-place update of the live Google post, and when it
   * was removed from Google. Optional so an older backend (which never sends them) still type-checks. */
  google_updated_at?: string | null;
  google_deleted_at?: string | null;
  /** GMB-12H-1 (additive, computed by the backend): whether "Update on Google" / "Unpublish from Google"
   * are available right now. The ONLY source of that decision — never derive it from `workflow_status`
   * (the backend also checks the post type and that its Google link has not expired). Absent = false. */
  can_update_on_google?: boolean;
  can_unpublish_from_google?: boolean;

  /** GMB-12H-2 (additive, read-only): who approved the current snapshot (`null` for older approvals),
   * and the classified reason the system did not approve, or withdrew, a series draft. Optional so an
   * older backend still type-checks. Map codes through `holdReasonMessage`; never render them raw. */
  approved_by?: GmbPostApprovedBy | null;
  automation_hold_reason?: string | null;

  /** GMB-12I-1 (additive, read-only): the latest "Check Google" result — only for a PUBLISH_UNKNOWN
   * post read through `GET /gmb/posts/{id}`. `can_mark_not_published` is the backend's own decision. */
  publication_check?: GmbPublicationCheck | null;
}

/** GMB-12I-1: outcome of a "Check Google" — never carries a Google resource id. */
export type GmbPublicationCheckOutcome = "FOUND_LINKED" | "FOUND_EXPIRED" | "NOT_FOUND" | "AMBIGUOUS" | "FAILED";

export interface GmbPublicationCheck {
  outcome: GmbPublicationCheckOutcome;
  /** Classified reason for FAILED (e.g. `GOOGLE_UNAVAILABLE`); never rendered raw. */
  reason: string | null;
  checked_at: string;
  can_mark_not_published: boolean;
}

/** `POST /gmb/posts/{id}/verify-publication` response data. */
export interface GmbPublicationVerification {
  outcome: GmbPublicationCheckOutcome;
  reason: string | null;
  workflow_status: GmbPostWorkflowStatus | null;
  post: GmbPost;
}

/* ------------------------------------------------------------ GMB-10D/10E: thumbnail + media status */

/** GMB-10D: lifecycle of a post attempt's AI-generated thumbnail (`GmbPostResponse.image_status`). */
export type GmbPostImageStatus = "SKIPPED" | "PENDING" | "SUCCEEDED" | "FAILED" | "EXPIRED";

/** GMB-10E: what happened to the thumbnail when the post was published to Google
 * (`GmbPostResponse.google_media_status`). The four `TEXT_ONLY_*` values are all "published without
 * media, for a documented reason" — none of them alone means Google rejected anything. */
export type GmbGoogleMediaStatus =
  | "ATTACHED"
  | "UNCONFIRMED"
  | "TEXT_ONLY_NO_IMAGE"
  | "TEXT_ONLY_OBJECT_MISSING"
  | "TEXT_ONLY_INELIGIBLE"
  | "TEXT_ONLY_MEDIA_REJECTED";

/* ------------------------------------------------------------------------ GMB-10F: one-time scheduling */

/** GMB-10F: lifecycle of one `GmbPostSchedule` row — entirely separate from `GmbPostWorkflowStatus` and
 * from `GmbPostSeriesOccurrenceStatus` (see that type's own docstring for why these three are kept as
 * distinct unions rather than merged). */
export type GmbPostScheduleStatus = "SCHEDULED" | "PUBLISHING" | "PUBLISHED" | "FAILED" | "UNKNOWN" | "CANCELLED" | "MISSED";

/** `POST /gmb/posts/{id}/schedule`. `time_zone` omitted uses the location's own business-context
 * default; if the location has none either, the request is rejected — never inferred from the address,
 * an offset, or the browser's timezone. */
export interface GmbPostScheduleInput {
  /** The owner's LOCAL wall time, exactly `YYYY-MM-DDTHH:MM` — no offset, no trailing `Z`. */
  scheduled_for_local: string;
  time_zone?: string | null;
}

/** `PUT /gmb/posts/{id}/schedule`. `version` is the optimistic-concurrency token from the schedule the
 * client last read — a stale value is a 409, never silently retried. */
export interface GmbPostRescheduleInput extends GmbPostScheduleInput {
  version: number;
}

export interface GmbPostSchedule {
  id: string;
  post_id: string;
  status: GmbPostScheduleStatus;
  /** The authoritative execution instant, UTC. */
  scheduled_for: string;
  time_zone: string;
  /** Snapshot of the owner's local wall time at scheduling time — display only, never re-derive a new
   * local time from `scheduled_for`/`time_zone` instead of using this. */
  scheduled_for_local: string;
  version: number;
  created_at: string;
  cancelled_at: string | null;
  published_at: string | null;
  /** Short machine code for a non-success terminal state (e.g. from a fire-time precondition failure). */
  failure_reason: string | null;
  /** Sanitized message, safe to display; paired with `failure_reason`. */
  failure_message: string | null;
  /** The UTC offset that applied at `scheduled_for` in `time_zone` (e.g. "-04:00"); for an ambiguous
   * fall-back local time this is the resolved (first-occurrence) offset. Backend-computed — never
   * recompute DST/offset math client-side. */
  utc_offset: string;
}

/* --------------------------------------------------------------------- GMB-10G: recurring post series */

/** GMB-10G: lifecycle of a recurring SERIES (the recurrence definition itself, not one occurrence).
 * `ACTIVE <-> PAUSED`; `COMPLETED`/`CANCELLED` are terminal. There is deliberately no ERROR state — a
 * cause is always a `paused_reason` code instead. */
export type GmbPostSeriesStatus = "ACTIVE" | "PAUSED" | "COMPLETED" | "CANCELLED";

/** GMB-10G: why a series is currently PAUSED. `null` whenever `status !== "PAUSED"`. A closed,
 * Sendlo-owned vocabulary (unlike e.g. `GmbLocation.business_status`, which is Google's own growing
 * enum) — never render one of these raw; map each to a friendly label. */
export type GmbPostSeriesPausedReason =
  | "OWNER"
  | "LOCATION_CONTENT_EXPIRED"
  | "LOCATION_DISABLED"
  | "ACCOUNT_DISCONNECTED"
  | "CONSECUTIVE_FAILURES"
  | "NO_APPROVALS";

/** GMB-10G: lifecycle of ONE occurrence (one slot of one series). The scheduling/publishing states
 * (`SCHEDULED`/`PUBLISHING`/`PUBLISHED`/`FAILED`/`UNKNOWN`/`MISSED`) mirror `GmbPostScheduleStatus`
 * exactly, but this is a DELIBERATELY SEPARATE union — an occurrence has its own pre-schedule states
 * (`PENDING_GENERATION`/`GENERATING`/`AWAITING_APPROVAL`) and its own side-exit states
 * (`GENERATION_FAILED`/`EXPIRED`/`SKIPPED`/`CANCELLED`) that a schedule can never be in, and several
 * string values (`CANCELLED`, `FAILED`, `PUBLISHED`, `PUBLISHING`) intentionally collide in spelling but
 * NOT in meaning across `GmbPostWorkflowStatus`/`GmbPostScheduleStatus`/this type — never merge these
 * three state machines into one shared enum or one shared status-badge presentation map. */
export type GmbPostSeriesOccurrenceStatus =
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

export type GmbPostSeriesFrequencyUnit = "DAY" | "WEEK";
/** Three-letter, uppercase — exactly what the backend's `Weekday` literal and `weekday_labels()` use.
 * NOT the same spelling as `GmbLocation.regular_hours`'s Google-derived full weekday names. */
export type GmbPostSeriesWeekday = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";
export type GmbPostSeriesTopicMode = "AUTO" | "MANUAL";

/** Input to EVERY future generation this series produces — never content itself. Shared shape for create
 * (`SeriesTemplate`, all fields meaningful) and the request builder below converts a patch from it. */
export interface GmbPostSeriesTemplate {
  topic_mode: GmbPostSeriesTopicMode;
  /** MANUAL only — required when `topic_mode === "MANUAL"`, forbidden (422) otherwise. */
  topic: string | null;
  details: string | null;
  cta_text: string | null;
  /** OWNER-INPUT-ONLY structured CTA, same rules as `GmbPost`'s own CTA fields. */
  cta_action_type: GmbCtaActionType | null;
  cta_url: string | null;
}

/** `PUT /gmb/post-series/{id}` request's `template` key: every field optional, `exclude_unset` merge —
 * an omitted key leaves that template field unchanged; a key sent as `null` clears it. Distinct from
 * `GmbPostSeriesTemplate` (create) the same way `GmbBusinessContextInput` differs from
 * `GmbBusinessContext`: optional-and-nullable are two different things here. */
export interface GmbPostSeriesTemplatePatch {
  topic_mode?: GmbPostSeriesTopicMode;
  topic?: string | null;
  details?: string | null;
  cta_text?: string | null;
  cta_action_type?: GmbCtaActionType | null;
  cta_url?: string | null;
}

/** `POST /gmb/locations/{id}/post-series`. `weekdays` is required (non-empty) when
 * `frequency_unit === "WEEK"`; `time_zone` omitted uses the location's context default (rejected if it
 * has none). Exactly one of `end_date`/`max_occurrences` is typically set, but the backend does not
 * itself require mutual exclusion — pass what the owner chose. */
export interface GmbPostSeriesCreateInput {
  frequency_unit: GmbPostSeriesFrequencyUnit;
  /** 1–30. */
  interval: number;
  weekdays: GmbPostSeriesWeekday[];
  /** Exactly `HH:MM`, 24-hour. */
  local_time: string;
  time_zone?: string | null;
  /** `YYYY-MM-DD`, the series' own local zone — today or later; immutable after creation. */
  start_date: string;
  end_date?: string | null;
  /** 1–366. */
  max_occurrences?: number | null;
  template?: GmbPostSeriesTemplate;
  /** GMB-12H-2: omitted means MANUAL (the backend default). */
  approval_mode?: GmbPostSeriesApprovalMode;
}

/** `PUT /gmb/post-series/{id}`. Partial: only the keys present are changed (`exclude_unset`).
 * `start_date` is not editable (sending it is a 422 — the request forbids extra fields). `version` is
 * always required — the optimistic-concurrency token from the series the client last read. */
export interface GmbPostSeriesUpdateInput {
  version: number;
  frequency_unit?: GmbPostSeriesFrequencyUnit;
  interval?: number;
  weekdays?: GmbPostSeriesWeekday[];
  local_time?: string;
  time_zone?: string | null;
  end_date?: string | null;
  max_occurrences?: number | null;
  template?: GmbPostSeriesTemplatePatch;
  /** GMB-12H-2: sent only when it changes. */
  approval_mode?: GmbPostSeriesApprovalMode;
}

export interface GmbPostSeries {
  id: string;
  gmb_location_id: string;
  status: GmbPostSeriesStatus;
  paused_reason: GmbPostSeriesPausedReason | null;
  frequency_unit: GmbPostSeriesFrequencyUnit;
  interval: number;
  /** Three-letter weekday codes, ascending — e.g. `["MON", "WED", "FRI"]`. Meaningful only for
   * `frequency_unit === "WEEK"`. */
  weekdays: GmbPostSeriesWeekday[];
  local_time: string;
  time_zone: string;
  start_date: string;
  end_date: string | null;
  max_occurrences: number | null;
  template: GmbPostSeriesTemplate;
  /** GMB-12H-2: MANUAL | AUTO. Optional so an older backend (which never sends it) reads as MANUAL. */
  approval_mode?: GmbPostSeriesApprovalMode;
  version: number;
  /** Bumped whenever a PATTERN field changes (frequency/interval/weekdays/local_time/time_zone) —
   * future, not-yet-materialized occurrences are re-derived when this moves. Informational; never sent
   * on a request (the request's own `version` is the CAS token, not this one). */
  pattern_version: number;
  consecutive_failures: number;
  consecutive_unapproved: number;
  created_at: string;
  updated_at: string;
  paused_at: string | null;
  cancelled_at: string | null;
  completed_at: string | null;
}

/** GMB-11F: known pre-generation block codes (the backend may add more — always fall back to `failure_message`). */
export type GmbPostGenerationBlockReason = "NO_TOPIC_AVAILABLE" | "TOPIC_UNRELATED";

export interface GmbPostSeriesOccurrence {
  id: string;
  series_id: string;
  /** The LOCAL date — this occurrence's identity within the series (never two occurrences share one). */
  occurrence_date: string;
  scheduled_local: string;
  /** UTC — the only execution instant that matters operationally. */
  scheduled_for: string;
  time_zone: string;
  /** Whether this slot's local time landed on a DST transition and had to be adjusted — display only. */
  dst_adjusted: boolean;
  status: GmbPostSeriesOccurrenceStatus;
  /** `null` until a draft has been generated for this slot (e.g. still `PENDING_GENERATION`). */
  post_id: string | null;
  /** `null` until this occurrence has an active one-time schedule (e.g. before approval). */
  schedule_id: string | null;
  failure_reason: string | null;
  failure_message: string | null;
  /** GMB-11F: stable code when the latest generation try was refused BEFORE any AI call (no post exists),
   * e.g. `NO_TOPIC_AVAILABLE`. `null` for AI/content failures; optional because older backends omit it. */
  generation_block_reason?: GmbPostGenerationBlockReason | string | null;
  created_at: string;
  updated_at: string;
  /** Backend-computed, same meaning as `GmbPostSchedule.utc_offset`. */
  utc_offset: string;
}

/** The minimal `series` ref embedded on `GmbPostResponse` — deliberately NOT the full `GmbPostSeries`;
 * fetch the series separately (`getPostSeries`) if more is needed. */
export interface GmbPostSeriesRef {
  series_id: string;
  occurrence_id: string;
  occurrence_date: string;
}

/** `POST /gmb/locations/{id}/posts/generate`. `offer_details` / `event_details` are required (non-empty)
 * for OFFER / EVENT respectively; the backend is authoritative. */
export interface GmbPostGenerateInput {
  post_type: GmbPostType;
  topic?: string | null;
  details?: string | null;
  cta_text?: string | null;
  offer_details?: string | null;
  event_details?: string | null;
}

/**
 * `PUT /gmb/posts/{id}` is a FULL REPLACEMENT of every editable field, every time (contract §11). A
 * missing or null CTA field CLEARS the stored structured CTA, so this type has no optional keys and is
 * never `Partial<>`: a caller must state every field, using `null` for "cleared".
 */
export interface GmbPostUpdateInput {
  title: string | null;
  body: string;
  cta_text: string | null;
  cta_action_type: GmbCtaActionType | null;
  cta_url: string | null;
}

/* ------------------------------------------------------------- GMB-11G: owner service catalog */

/** Where a service in the merged view comes from — computed by the backend, never stored. */
export type GmbServiceSource = "GOOGLE" | "OWNER" | "BOTH";

/** A service the owner entered in Sendlo. Sendlo data only — never written to Google. */
export interface GmbOwnerService {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
}

/** One logical service in the merged, read-only view. Google entries are never editable;
 * `owner_service` is the editable Sendlo row when one exists (`OWNER` or `BOTH`). */
export interface GmbServiceEntry {
  name: string;
  description: string | null;
  source: GmbServiceSource | string;
  eligible_for_auto: boolean;
  owner_service: GmbOwnerService | null;
}

export interface GmbServicesView {
  items: GmbServiceEntry[];
  /** How many services AUTO topic selection can choose from right now (Google + active owner, deduplicated). */
  eligible_for_auto_count: number;
  owner_services_count: number;
  owner_services_limit: number;
}

export interface GmbOwnerServiceInput {
  name: string;
  description?: string | null;
}

export interface GmbOwnerServicesCreateResult {
  created: GmbOwnerService[];
  skipped: { name: string; reason: "DUPLICATE" | string }[];
}

/** Partial update: only the keys present are changed; `description: null` clears it. */
export interface GmbOwnerServiceUpdateInput {
  name?: string;
  description?: string | null;
  active?: boolean;
}

/* ------------------------------------------------------------------- GMB-AUDIT-1: Deep Audit */
// Transcribed from gmb-service `app/schemas/audit.py` (`audit_dict` / `findings_list`), `services/audit/
// scoring.py` (`DomainScore.as_dict`), `services/audit/snapshot.py` (`SourceResult.as_dict`), `services/audit/
// engine.py` (`Finding.result_dict` / `evidence_dict`) and `services/audit/ai.py` (`AUDIT_AI_SCHEMA`) at backend
// commit 0d19c95, and the contract's §27.20. Enum-like strings keep a `| string` escape so an unknown future
// value still renders (as its raw form) instead of breaking the page.

export type GmbAuditStatus = "QUEUED" | "COLLECTING" | "ANALYZING" | "AI_ANALYZING" | "COMPLETED" | "PARTIAL" | "FAILED";

/**
 * GMB-AUDIT-4 `GET /gmb/audits` row: the stored result-tier values exactly as recorded (never recalculated).
 * `location_name` is null when Google's profile data for the name is past its retention — never guess one.
 * `report_available` = a finished audit with a stored result, i.e. a PDF can be downloaded.
 */
export interface GmbAuditHistoryItem {
  id: string;
  location_id: string;
  location_name: string | null;
  location_name_available: boolean;
  status: GmbAuditStatus | string;
  is_terminal: boolean;
  failure_reason: string | null;
  created_at: string;
  completed_at: string | null;
  overall_score: number | null;
  overall_band: string | null;
  risk_gate: string | null;
  coverage_pct: number | null;
  confidence_label: string | null;
  analysis_source: string | null;
  /** GMB-AUDIT-5 (optional; older responses omit it): who started the run. */
  triggered_by?: "OWNER" | "SCHEDULE";
  evidence_available: boolean;
  report_available: boolean;
  result_expires_at: string | null;
}

export interface GmbAuditHistoryQuery {
  locationId?: string;
  status?: GmbAuditStatus;
  page: number;
  pageSize: number;
}

export type GmbAuditFailureReason =
  | "location_unavailable"
  | "account_disconnected"
  | "google_auth_failed"
  | "no_google_data"
  | "internal_error"
  | "max_attempts_exceeded";

export type GmbAuditBand = "EXCELLENT" | "GOOD" | "NEEDS_ATTENTION" | "POOR" | "ACTION_REQUIRED" | "INSUFFICIENT_DATA";
export type GmbAuditRiskGate = "NONE" | "HIGH" | "CRITICAL";
export type GmbAuditConfidenceLabel = "HIGH" | "MEDIUM" | "LOW";
export type GmbAuditDomain =
  | "PROFILE"
  | "CATEGORIES"
  | "SERVICES"
  | "REPUTATION"
  | "PHOTOS"
  | "POSTS"
  | "LOCAL_RELEVANCE"
  | "PERFORMANCE"
  | "RISK";
export type GmbAuditOutcome = "PASS" | "PARTIAL" | "FAIL" | "UNKNOWN" | "NA" | "OBSERVED";
export type GmbAuditSeverity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO";
export type GmbAuditSourceState = "OK" | "TRUNCATED" | "FAILED" | "UNAVAILABLE" | "SKIPPED";
/** `AI` = a validated model answer; `TEMPLATE` = the deterministic fallback (same shape). Null until finished. */
export type GmbAuditAnalysisSource = "AI" | "TEMPLATE";

/** One weighted domain. `score` is null whenever `status` is `INSUFFICIENT_DATA` — never render it as 0. */
export interface GmbAuditDomainScore {
  domain: GmbAuditDomain | string;
  label: string;
  weight: number;
  status: "SCORED" | "INSUFFICIENT_DATA";
  score: number | null;
  /** 0–1 */
  coverage: number;
  /** 0–1 */
  confidence: number;
  /** Count per outcome. */
  counts: Partial<Record<GmbAuditOutcome, number>>;
}

/** `RISK` is a gate, not a weighted domain. `failed_checks` are check ids (e.g. `RSK_001`). */
export interface GmbAuditRiskScore {
  domain: "RISK";
  label: string;
  weight: 0;
  status: "GATE";
  gate: GmbAuditRiskGate;
  failed_checks: string[];
}

export interface GmbAuditSourceResult {
  state: GmbAuditSourceState | string;
  /** A value-free classification (`permission_denied`, `rate_limited`, `not_found`, `auth_expired`, …) or null. */
  reason: string | null;
  fetched_at: string | null;
}

export interface GmbAuditScore {
  overall_score: number | null;
  overall_band: GmbAuditBand | string;
  action_required: boolean;
  risk_gate: GmbAuditRiskGate | string;
  /** 0–100 */
  coverage_pct: number | null;
  /** 0–1 */
  confidence: number | null;
  confidence_label: GmbAuditConfidenceLabel | null;
  domain_scores: Record<string, GmbAuditDomainScore | GmbAuditRiskScore>;
  /** Keyed by source (`PROFILE`, `CATEGORIES`, `GOOGLE_UPDATED`, `ATTRIBUTES`, `REVIEWS`, `LOCAL_POSTS`, `MEDIA`,
   * `PERFORMANCE`, `SENDLO_CONFIG`). */
  source_status: Record<string, GmbAuditSourceResult>;
  finding_counts: Partial<Record<GmbAuditOutcome, number>>;
}

/** Google-derived; present only while `evidence_available` is true. */
export interface GmbAuditBusiness {
  name: string | null;
  primary_category: string | null;
  locality: string | null;
  early_stage_profile: boolean;
}

export interface GmbAuditStatement {
  text: string;
  finding_ids: string[];
}

/** GMB-AUDIT-3.2: the only sections the backend may replace wholesale with its deterministic (template) text. */
export type GmbAuditDeterministicSection = "executive_summary" | "overall_interpretation";

export interface GmbAuditAnalysis {
  /**
   * GMB-AUDIT-3.2 (optional; absent on older audits and on fully AI answers): sections of an AI analysis
   * that hold the deterministic evidence-based text instead of AI text. A whole-answer fallback is
   * `analysis_source: "TEMPLATE"` instead, never this list.
   */
  deterministic_sections?: Array<GmbAuditDeterministicSection | string>;
  executive_summary: GmbAuditStatement[];
  overall_interpretation: GmbAuditStatement;
  strengths: GmbAuditStatement[];
  top_priorities: Array<{
    priority: number;
    title: string;
    why_it_matters: string;
    recommended_action: string;
    finding_ids: string[];
    /** GMB-AUDIT-3.2: `true` = inserted by the backend from the finding's fixed catalogue text (a score-capping risk). */
    deterministic?: boolean;
    /** GMB-AUDIT-3 (added by the backend, absent on older audits): lowest confidence of the cited findings, 0–1. */
    confidence?: number;
    /** A cited finding has a Sendlo feature that helps with it today. */
    sendlo_can_assist?: boolean;
    /** Some part of the fix must be done by the owner outside Sendlo (e.g. on Google). */
    owner_action_required?: boolean;
    /** The cited findings' measured detail lines (at most 3). */
    evidence?: string[];
  }>;
  opportunities: GmbAuditStatement[];
  domain_insights: Array<{ domain: GmbAuditDomain | string; text: string; finding_ids: string[] }>;
  review_themes: Array<{
    theme: string;
    sentiment: "PRAISE" | "COMPLAINT" | string;
    text: string;
    finding_ids: string[];
    review_refs: string[];
  }>;
  local_relevance_insights: GmbAuditStatement[];
  keyword_insights: GmbAuditStatement[];
  /** `deterministic: true` = a step the backend inserted from the audit's checks (GMB-AUDIT-3.2). */
  thirty_day_plan: Array<{ week: number; action: string; finding_ids: string[]; deterministic?: boolean }>;
  /** `feature` is a Sendlo action KEY (e.g. `POST_CREATION`), the same key as a finding's `sendlo_action.key`. */
  sendlo_actions: Array<{ feature: string; text: string; finding_ids: string[] }>;
}

export interface GmbAudit {
  id: string;
  location_id: string;
  audit_type: "GMB" | string;
  status: GmbAuditStatus | string;
  /** Coarse stage indicator from the backend (0/25/60/80/100) — not a measured percentage. */
  progress_pct: number;
  is_terminal: boolean;
  failure_reason: GmbAuditFailureReason | string | null;
  attempt_count: number;
  engine_version: string;
  catalog_version: string;
  created_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  /** Null until the audit finishes with a result (always null for FAILED). */
  result: GmbAuditScore | null;
  business: GmbAuditBusiness | null;
  analysis: GmbAuditAnalysis | null;
  analysis_source: GmbAuditAnalysisSource | string | null;
  /** GMB-AUDIT-5 (optional; older responses omit it): who started the run. */
  triggered_by?: "OWNER" | "SCHEDULE";
  evidence_available: boolean;
  evidence_expires_at: string | null;
  result_expires_at: string | null;
  disclaimer: string;
  /** GMB-AUDIT-2 (additive, optional): weekly Performance series. Null while evidence is expired, when Performance was
   * unavailable, and absent on audits that ran before AUDIT-2 — always treat it as optional. */
  performance?: GmbAuditPerformance | null;
  /** GMB-AUDIT-2 (additive, optional): search terms for the last 3 complete months and the 3 before. */
  search_keywords?: GmbAuditSearchKeywords | null;
}

export type GmbAuditPerformanceSeries =
  | "search_impressions"
  | "maps_impressions"
  | "calls"
  | "website_clicks"
  | "direction_requests"
  | "bookings";

/** One 7-day bucket ending on `week_end`. A null value means Google returned no data for that week — never 0. */
export type GmbAuditPerformanceWeek = { week_start: string; week_end: string } & Record<GmbAuditPerformanceSeries, number | null>;

export interface GmbAuditPerformance {
  granularity: "WEEK";
  /** Last day included (Google's data lags a few days). */
  data_through: string;
  history_from: string | null;
  series: GmbAuditPerformanceSeries[];
  weeks: GmbAuditPerformanceWeek[];
}

/** `impressions` is null when Google reports only that the count is below `threshold`. */
export interface GmbAuditKeywordRow {
  keyword: string;
  impressions: number | null;
  below_threshold: boolean;
  threshold: number | null;
}

export interface GmbAuditKeywordPeriod {
  months: { from_month: string; to_month: string } | null;
  terms_reported: number;
  more_terms_not_collected?: boolean;
  top: GmbAuditKeywordRow[];
}

export interface GmbAuditSearchKeywords {
  granularity: "MONTH_RANGE";
  current: GmbAuditKeywordPeriod;
  previous: GmbAuditKeywordPeriod | null;
}

/** `POST /gmb/audits` — `created: false` means an audit for this location was already running and this IS it. */
export interface GmbAuditCreateResult extends GmbAudit {
  created: boolean;
}

export interface GmbAuditSendloAction {
  key: string;
  type: "SENDLO_AVAILABLE" | "SENDLO_FUTURE" | string;
  feature: string;
  label: string;
}

export interface GmbAuditFinding {
  finding_id: string;
  audit_id: string;
  check_id: string;
  rule_version: string;
  outcome: GmbAuditOutcome | string;
  severity: GmbAuditSeverity | string;
  impact_area: GmbAuditDomain | string;
  area: string;
  title: string;
  current_state: string;
  recommendation: string;
  /** 0–1 */
  confidence: number;
  source: string[];
  sendlo_action: GmbAuditSendloAction | null;
  created_at: string;
  /** Measured Google-derived values; null once the evidence has expired. */
  evidence: { detail: string | null; values: Record<string, unknown> } | null;
}

export interface GmbAuditFindingsResult {
  audit_id: string;
  status: GmbAuditStatus | string;
  count: number;
  findings: GmbAuditFinding[];
}

export interface GmbAuditFindingsFilter {
  domain?: string;
  outcome?: string;
}

/** The stable `errors[0].code` values `POST /gmb/audits` can answer 409 with. */
export type GmbAuditError = "ACCOUNT_DISCONNECTED" | "LOCATION_CONTENT_EXPIRED";

// ---------------------------------------------------------------------------------------------------------
// GMB-AUDIT-5: Action Center + recurring audits
// ---------------------------------------------------------------------------------------------------------

/** The owner's lifecycle — changed only by the owner. COMPLETED = "I did it", never "it is fixed". */
export type GmbActionStatus = "OPEN" | "IN_PROGRESS" | "COMPLETED" | "DISMISSED";
/** What later audits say — changed only by audits. VERIFIED_FIXED is final for that action. */
export type GmbActionVerification = "PENDING" | "STILL_DETECTED" | "VERIFIED_FIXED";
export type GmbActionView = "open" | "completed" | "dismissed" | "fixed" | "all";
export type GmbActionDismissReason = "NOT_APPLICABLE" | "ALREADY_HANDLED" | "NOT_A_PRIORITY";

export interface GmbAuditAction {
  id: string;
  location_id: string;
  check_id: string;
  severity: GmbAuditSeverity | string;
  impact_area: string;
  area: string;
  title: string;
  recommendation: string;
  sendlo_action: GmbAuditSendloAction | null;
  last_outcome: "FAIL" | "PARTIAL" | string;
  status: GmbActionStatus;
  status_changed_at: string | null;
  completed_at: string | null;
  dismissed_at: string | null;
  dismiss_reason: GmbActionDismissReason | null;
  verification: GmbActionVerification;
  verified_at: string | null;
  verified_by_audit_id: string | null;
  first_detected_at: string;
  last_detected_at: string;
  times_detected: number;
  /** The latest audit that detected it; `audit_id` is null once that audit has expired (30-day results). */
  source: {
    audit_id: string | null;
    finding_id: string;
    audit_available: boolean;
    first_audit_id: string | null;
    first_finding_id: string;
  };
  expires_at: string;
  version: number;
  /** GMB-AUTOFIX-P1 (additive; absent from older backends): where this issue can be fixed today. */
  fix?: GmbActionFix;
}

/** How an action can be resolved today. Sendlo never changes the Google profile from the Action Center itself. */
/** `AI_PROPOSAL` (GMB-AUTOFIX-P2) appears only while the backend has GMB_FIX_ENABLED on, for the description checks. */
export type GmbActionFixMode = "GUIDED_EXISTING" | "MANUAL_OUTSIDE" | "NONE" | "AI_PROPOSAL";

export type GmbActionFixWorkflowKey =
  | "REVIEW_REPLIES"
  | "REVIEW_AUTOMATION"
  | "POSTS"
  | "POST_SERIES"
  | "LOCATION_PHOTOS"
  | "OWNER_SERVICES"
  | "BUSINESS_CONTEXT"
  | "GOOGLE_RECONNECT";

export interface GmbActionFix {
  mode: GmbActionFixMode | string;
  /** An existing Sendlo workflow: the primary path for GUIDED_EXISTING, a related screen for MANUAL_OUTSIDE.
   * `available` is false when the feature is switched off on this deployment (the mode is then MANUAL_OUTSIDE). */
  workflow: { key: GmbActionFixWorkflowKey | string; label: string; available: boolean } | null;
  /** What the owner does in Google Business Profile: fixed Sendlo text plus Google's own entry point. */
  manual: { key: string; url: string; steps: string[] } | null;
  /** GMB-AUTOFIX-P2: present with mode AI_PROPOSAL. */
  proposal?: { kind: "DESCRIPTION" | string; sources: Array<"AI" | "OWNER" | string> };
}

/* ------------------------------------------------------------------ GMB-AUTOFIX-P2: description fixes */

export type GmbFixStatus =
  | "GENERATING"
  | "PROPOSED"
  | "APPROVED"
  | "EXECUTING"
  | "ACCEPTED_PENDING_GOOGLE"
  | "APPLIED"
  | "UNKNOWN"
  | "STALE"
  | "FAILED"
  | "REJECTED"
  | "CANCELLED"
  | "EXPIRED"
  | "SUPERSEDED"
  | "REVERTED_BY_GOOGLE";

export interface GmbAuditFix {
  id: string;
  action_id: string | null;
  location_id: string;
  check_id: string;
  /** `SERVICE_ITEMS` (GMB-AUTOFIX P3) fixes share the list/read routes but not this shape: `values` and
   * `proposed_value_hash` are null, `execution` differs, and they carry `services`/`lifecycle`. This build has no
   * services-fix UI, so they are filtered out wherever a fix is rendered (`latestFixFor`). */
  fix_kind: "DESCRIPTION" | "SERVICE_ITEMS" | string;
  status: GmbFixStatus | string;
  version: number;
  is_terminal: boolean;
  proposal_source: "AI" | "OWNER" | string;
  owner_edited: boolean;
  /** False once the 30-day content window has passed: `values` is then null (hashes and history remain). */
  content_available: boolean;
  values: { current: string | null; proposed: string | null; approved: string | null } | null;
  /** Echo back as `approved_value_hash` when approving — binds consent to the exact text shown. */
  proposed_value_hash: string | null;
  max_length: number;
  validation: Array<{ code: string; message: string }>;
  ai: { provider: string | null; model: string | null } | null;
  approval: { approved_at: string | null; consent_text_version: string | null } | null;
  execution: {
    attempt_count: number;
    next_attempt_at: string | null;
    write_started: boolean;
    failure_code: string | null;
    failure_retryable: boolean;
    google_result_code: string | null;
    applied_at: string | null;
    readback_checked_at: string | null;
    pending_recheck_until: string | null;
  };
  allowed: { edit: boolean; approve: boolean; reject: boolean; cancel: boolean; retry: boolean; regenerate: boolean };
  in_progress: boolean;
  proposal_expires_at: string | null;
  proposal_expired: boolean;
  content_expires_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  completed_at: string | null;
}

export interface GmbFixQuota {
  used: number;
  limit: number;
  remaining: number;
  resets_at: string;
}

export interface GmbFixCreateResult {
  fix: GmbAuditFix;
  quota: GmbFixQuota;
  created?: boolean;
}

export interface GmbActionSummary {
  open: number;
  completed: number;
  dismissed: number;
  fixed: number;
}

export interface GmbActionStatusInput {
  status: GmbActionStatus;
  dismiss_reason?: GmbActionDismissReason;
  expected_version?: number;
}

export type GmbAuditScheduleStatus = "ACTIVE" | "PAUSED" | "CANCELLED";
export type GmbAuditScheduleWeekday = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";
export type GmbAuditScheduleInterval = 1 | 2 | 4;

export interface GmbAuditSchedule {
  id: string;
  location_id: string;
  status: GmbAuditScheduleStatus;
  /** OWNER | ACCOUNT_DISCONNECTED | LOCATION_CONTENT_EXPIRED | LOCATION_UNAVAILABLE | CONSECUTIVE_FAILURES */
  paused_reason: string | null;
  interval_weeks: GmbAuditScheduleInterval;
  weekday: GmbAuditScheduleWeekday;
  local_time: string;
  time_zone: string;
  next_run_at: string | null;
  /** "YYYY-MM-DDTHH:MM" in the schedule's own time zone. */
  next_run_local: string | null;
  next_run_utc_offset: string | null;
  last_run_at: string | null;
  /** QUEUED | COMPLETED | PARTIAL | FAILED | SKIPPED | WITHDRAWN */
  last_run_status: string | null;
  last_run_reason: string | null;
  last_audit_id: string | null;
  consecutive_failures: number;
  runs_queued: number;
  usage: { estimated_runs_per_month: number; uses_ai: boolean };
  schedules_enabled: boolean;
  paused_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
  version: number;
}

export interface GmbAuditScheduleOptions {
  schedules_enabled: boolean;
  intervals: Array<{ interval_weeks: GmbAuditScheduleInterval; estimated_runs_per_month: number }>;
  weekdays: GmbAuditScheduleWeekday[];
  uses_ai: boolean;
  max_schedules: number;
}

export interface GmbAuditScheduleInput {
  interval_weeks: GmbAuditScheduleInterval;
  weekday: GmbAuditScheduleWeekday;
  local_time: string;
  time_zone: string;
  expected_version?: number;
}

/* ------------------------------------------------------------------ GMB-PHOTOS-1: business photos */

/** Google location-media gallery categories offered for bulk upload (COVER/PROFILE are deliberately not offered). */
export const GMB_PHOTO_CATEGORIES = [
  "ADDITIONAL",
  "EXTERIOR",
  "INTERIOR",
  "PRODUCT",
  "AT_WORK",
  "FOOD_AND_DRINK",
  "MENU",
  "COMMON_AREA",
  "ROOMS",
  "TEAMS",
] as const;
export type GmbPhotoCategory = (typeof GMB_PHOTO_CATEGORIES)[number];

/**
 * QUEUED (stored privately in Sendlo, waiting for the worker) → UPLOADING → PUBLISHED; or FAILED
 * (`failure_retryable` says whether Retry applies), UNKNOWN (Google MAY have it — never retried automatically),
 * REMOVED (deleted from Google through Sendlo, or found missing by a sync).
 */
export type GmbPhotoStatus = "QUEUED" | "UPLOADING" | "PUBLISHED" | "FAILED" | "UNKNOWN" | "REMOVED";

/** A photo uploaded through Sendlo. Never carries a storage key, Google media name or URL — bytes come only from the
 * owner-only preview route. */
export interface GmbLocationPhoto {
  id: string;
  location_id: string;
  batch_id: string | null;
  batch_index: number | null;
  category: GmbPhotoCategory | string;
  status: GmbPhotoStatus | string;
  filename: string | null;
  width: number;
  height: number;
  size_bytes: number;
  created_at: string;
  published_at: string | null;
  removed_at: string | null;
  /** OWNER (removed through Sendlo) | SYNC (found missing on Google). */
  removal_source: string | null;
  failure_reason: string | null;
  failure_message: string | null;
  failure_retryable: boolean | null;
  attempt_count: number;
  next_attempt_at: string | null;
  /** False once Sendlo's private copy is gone (retention): no preview, no retry. */
  has_local_copy: boolean;
  /** FAILED+retryable, or UNKNOWN (that retry needs `accept_duplicate_risk`). */
  can_retry: boolean;
  can_delete_from_google: boolean;
  /** PUBLISHED/UNKNOWN: deleting only Sendlo's record needs `keep_on_google=true`. */
  may_be_on_google: boolean;
}

export interface GmbPhotoRejection {
  index: number;
  filename: string | null;
  reason: string;
  /** Owner-facing text from the backend. */
  message: string;
}

export interface GmbPhotoBatchProgress {
  queued: number;
  uploading: number;
  published: number;
  failed: number;
  unknown: number;
  removed: number;
  accepted: number;
  rejected: number;
  /** No accepted photo is still QUEUED or UPLOADING. */
  done: boolean;
}

export interface GmbPhotoBatch {
  batch_id: string;
  location_id: string;
  category: GmbPhotoCategory | string;
  file_count: number;
  created_at: string | null;
  replayed: boolean;
  accepted: GmbLocationPhoto[];
  rejected: GmbPhotoRejection[];
  progress: GmbPhotoBatchProgress;
}

export interface GmbPhotoSyncResult {
  checked: number;
  still_on_google: number;
  removed: number;
  not_checked: number;
  google_media_total: number;
}
