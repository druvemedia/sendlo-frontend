/**
 * Hand-written DTOs for `gmb-service` (Google Business Profile review-reply + Local Post
 * automation), transcribed from the authoritative contract at
 * `products/sendlo-backend/sendlo/docs/GMB_FRONTEND_INTEGRATION.md` (backend frozen at
 * commit 7b811c82955c87448f99c353b9f9b37fc78fee65).
 *
 * Self-contained — no cross-import from `types/review.ts`, matching the existing
 * per-module convention (see `src/api/review.ts`'s own header comment).
 *
 * Defined so far: accounts/locations (Checkpoint 1-2), business context / automation settings
 * (Checkpoint 3), reviews + the AI reply workflow (Checkpoint 4), and Local Posts + the structured CTA
 * (Checkpoint 5).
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
}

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
}

/* --------------------------------------------------------------- Automation settings (§5, §6) */

export type GmbAutomationStatus = "AUTOMATION_ENABLED" | "AUTOMATION_DISABLED";

export interface GmbAutomationSettings {
  gmb_location_id: string;
  status: GmbAutomationStatus;
  auto_reply_min_rating: number;
  auto_reply_max_rating: number;
}

/**
 * `PUT /gmb/locations/{id}/automation` is FULL REPLACEMENT with server defaults (contract §5): a bare
 * `{}` silently resets status to AUTOMATION_ENABLED and the range to 3–5. So every field is required
 * here — deliberately not `Partial<>` — and a caller must always send the complete intended state.
 */
export interface GmbAutomationSettingsInput {
  status: GmbAutomationStatus;
  auto_reply_min_rating: number;
  auto_reply_max_rating: number;
}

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

export interface GmbReview {
  id: string;
  gmb_location_id: string;
  google_review_id: string;
  reviewer_display_name: string | null;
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
  /** Sendlo's own lifecycle marker (currently always "DISCOVERED"). NOT the AI reply workflow status. */
  reply_state: string;
  last_synced_at: string;
}

/* ------------------------------------------------------------------ Reply workflow (§6, §7) */

export type GmbReplyWorkflowStatus =
  | "GENERATED"
  | "EDITED"
  | "APPROVED"
  | "PUBLISHED"
  | "PUBLISH_FAILED"
  | "CONFLICT";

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
  | "PUBLISH_UNKNOWN";

/** Exactly six values. The deprecated GET_OFFER is deliberately absent (it 422s). */
export type GmbCtaActionType = "BOOK" | "ORDER" | "SHOP" | "LEARN_MORE" | "SIGN_UP" | "CALL";

export interface GmbPost {
  id: string;
  gmb_location_id: string;
  post_type: GmbPostType;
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
