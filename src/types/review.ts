/**
 * Review Collector — CONSOLE (business-owner) contract types.
 *
 * Source of truth: docs/FRONTEND_REVIEW_COLLECTOR_AUDIT.md §3.2 — the
 * `/api/v1/review/*` surface (creator JWT, gateway vhost, server-enforced
 * per-owner ownership → not-owned resources return 404, never 403).
 *
 * Scope note (FRONTEND-1 Scope B): this file covers the console surface only.
 * The anonymous customer collector (`/api/v1/r/*`, audit §3.1) lives in the
 * separate `products/sendlo-collector` app; the Super Admin proxy contract
 * (audit §3.3, blocked by BACKEND GAP-1) lives in `sendlo-admin`.
 *
 * Every field below was transcribed from the audit's verified inventory. Where
 * the audit does not fully pin a shape it is called out with a `BACKEND GAP` or
 * a `re-verify` note rather than guessed.
 */

/* ------------------------------------------------------------------ Businesses */
// console/businesses.py — BusinessResponse

export interface BusinessResponse {
  id: string;
  name: string;
  description: string | null;
  niche: string | null;
  niche_id: string | null;
  is_active: boolean;
  /** Owner-managed branding shown on the public collector's landing screen. */
  logo_url: string | null;
  welcome_image_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface BusinessCreateInput {
  /** 1..255 */
  name: string;
  /** ≤ 8000 */
  description?: string;
  /** ≤ 120 (free text) */
  niche?: string;
  /**
   * uuid. FRONTEND-7: resolved via GAP-5's `GET /review/catalog` — the console
   * now has a real niche list to pick from (`NicheSelect`), rather than the
   * owner supplying an id by hand.
   */
  niche_id?: string;
}

export type BusinessUpdateInput = Partial<BusinessCreateInput> & {
  is_active?: boolean;
};

/* ------------------------------------------------------------------ Locations */
// console/locations.py — LocationResponse

export interface LocationResponse {
  id: string;
  business_id: string;
  name: string;
  address: string | null;
  area_served: string | null;
  google_review_url: string | null;
  /** Task 16: the Google Business Profile location the owner linked. Absent from an older backend. */
  gmb_location_id?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface LocationCreateInput {
  /** 1..255 */
  name: string;
  /** ≤ 1024 */
  address?: string;
  /** ≤ 255 */
  area_served?: string;
  /** ≤ 2048 */
  google_review_url?: string;
}

export type LocationUpdateInput = Partial<LocationCreateInput> & {
  is_active?: boolean;
};

/* ------------------------------------------------------------------ Campaigns */
// console/campaigns.py — CampaignResponse

/** Reporting dimension only — never changes collector behaviour (audit §3.2). */
export type CampaignType =
  | "RECEPTION"
  | "BILLING"
  | "STAFF"
  | "WHATSAPP"
  | "OTHER";

export interface CampaignResponse {
  id: string;
  location_id: string;
  name: string;
  campaign_type: CampaignType;
  /** opaque token that keys the public `/r/{public_token}` collector route */
  public_token: string;
  /** absolute customer-facing URL (`${REVIEW_PUBLIC_BASE_URL}/r/{public_token}`) */
  public_review_url: string;
  google_review_url: string | null;
  /** campaign override ?? location default */
  effective_google_review_url: string | null;
  is_active: boolean;
  /**
   * Free-form dict — undocumented schema (audit §4, GAP-7). Treated as opaque
   * until a `settings` schema or a `/kit` endpoint lands.
   */
  settings: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface CampaignCreateInput {
  name: string;
  /** defaults to "OTHER" server-side */
  campaign_type?: CampaignType;
  google_review_url?: string;
  settings?: Record<string, unknown>;
}

export type CampaignUpdateInput = Partial<CampaignCreateInput> & {
  is_active?: boolean;
};

/** `GET /review/campaigns/{id}/qr?format=` — raw image body, NOT the JSON envelope. */
export type QrFormat = "png" | "svg";

/* ----------------------------------------------------------- Business context */
// console/business_context.py — owner writes only the BUSINESS_OWNER layer.

/** All fields optional (audit §3.2). */
export interface BusinessContextContent {
  /** ≤ 255 */
  brand_tone?: string;
  /** ≤ 16 */
  language?: string;
  preferred_terminology?: Record<string, string>;
  services?: string[];
  products?: string[];
  areas_served?: string[];
  emphasize?: string[];
  avoid?: string[];
  seo_keywords?: string[];
  /** ≤ 8000 */
  review_writing_preferences?: string;
  /** ≤ 8000 */
  additional_instructions?: string;
}

export type BusinessContextSource = "BUSINESS_OWNER" | "SUPER_ADMIN";

/**
 * VERIFIED (FRONTEND-3) against
 * `review-service/app/schemas/business_context.py :: BusinessContextVersionResponse`.
 *
 * The content fields are **FLAT** on the version object — there is NO `content`
 * nesting. Note two shape differences vs. the editable `BusinessContextContent`:
 *  - `language` is a NON-nullable `str` on the response (the writer defaults it),
 *  - `preferred_terminology` / `services` / `products` come back as `dict|null` /
 *    `list|null` (the API does not re-narrow them to `string`).
 * These are modelled precisely below rather than `extends BusinessContextContent`.
 */
export interface BusinessContextVersionResponse {
  id: string;
  business_id: string;
  source: BusinessContextSource;
  version: number;
  is_active: boolean;
  brand_tone: string | null;
  language: string;
  preferred_terminology: Record<string, string> | null;
  services: string[] | null;
  products: string[] | null;
  areas_served: string[] | null;
  emphasize: string[] | null;
  avoid: string[] | null;
  seo_keywords: string[] | null;
  review_writing_preferences: string | null;
  additional_instructions: string | null;
  created_by_user_id: string | null;
  /** a plain string on this layer, not a uuid (backend schema) */
  created_by_admin_id: string | null;
  created_at: string;
  updated_at: string;
}

/** `GET /review/businesses/{id}/context` */
export interface BusinessContextResponse {
  versions: BusinessContextVersionResponse[];
  active_owner: BusinessContextVersionResponse | null;
  active_super_admin: BusinessContextVersionResponse | null;
}

/* --------------------------------------------------------- Service adopt-list */
// console/business_services.py

export interface ServiceOffering {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  position: number;
  is_enabled: boolean;
}

/** `GET /review/businesses/{id}/services` */
export interface BusinessServicesResponse {
  niche_id: string | null;
  services: ServiceOffering[];
}

/** `PUT /review/businesses/{id}/services` — replaces the enabled set. */
export interface SetBusinessServicesInput {
  /** ≤ 100 */
  enabled_service_ids: string[];
}

/* ------------------------------------------- Per-business questionnaire drafts */
// console/questionnaire_drafts.py

export type QuestionnaireDraftStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type QuestionnaireDraftGeneratedBy = "MANUAL" | "AI";
export type QuestionnaireQuestionKind =
  | "SINGLE_SELECT"
  | "MULTI_SELECT"
  | "TEXT";

export interface QuestionnaireQuestionOption {
  id: string;
  value: string;
  label: string;
  position: number;
}

export interface QuestionnaireDraftQuestion {
  id: string;
  kind: QuestionnaireQuestionKind;
  prompt: string;
  position: number;
  is_required: boolean;
  max_length: number | null;
  options: QuestionnaireQuestionOption[];
}

export interface QuestionnaireDraftSummary {
  id: string;
  question_set_id: string;
  /** null for a global catalog draft (admin surface); a uuid for a business draft */
  business_id: string | null;
  version: number;
  status: QuestionnaireDraftStatus;
  generated_by: QuestionnaireDraftGeneratedBy;
  generation_provider: string | null;
  generation_model: string | null;
  generation_input_hash: string | null;
  source_version_id: string | null;
  generated_at: string | null;
  created_at: string;
}

export interface QuestionnaireDraftResponse extends QuestionnaireDraftSummary {
  /** FRONTEND-4: verified `dict | None` in review-service
   * schemas/questionnaire_draft.py `DraftVersionResponse` — nullable, was `Record<…>`. */
  generation_input_snapshot: Record<string, unknown> | null;
  generation_prompt_tokens: number | null;
  generation_completion_tokens: number | null;
  question_count: number;
  questions: QuestionnaireDraftQuestion[];
}

/** `GET {base}/questionnaire-drafts` */
export interface QuestionnaireDraftListResponse {
  drafts: QuestionnaireDraftSummary[];
}

/** `POST {base}/questionnaire-drafts` */
export interface GenerateQuestionnaireDraftInput {
  /** ≤ 2000 */
  objective?: string;
}

/** `POST {base}/questionnaire-drafts/{v}/publish` */
export interface PublishQuestionnaireDraftResponse {
  question_set_version_id: string;
  version: number;
  status: QuestionnaireDraftStatus;
  /** FRONTEND-4: verified `datetime | None` (set on the publish that returns it, but
   * the schema field is nullable). */
  published_at: string | null;
  previous_version_id: string | null;
}

/**
 * FRONTEND-4: the exact `TIMESERIES_METRICS` frozenset from review-service
 * analytics_service.py. A `metric` outside this set 422s with a message that
 * lists the valid values. Kept as a doc-synced constant (see
 * `useReviewAnalytics` for the choice rationale) with a test that pins it.
 */
export const REVIEW_TIMESERIES_METRICS = [
  "sessions_started",
  "sessions_rated",
  "reviews_collected",
  "private_feedback",
  "reviews_generated",
  "reviews_copied",
  "google_redirects",
] as const;
export type ReviewTimeseriesMetric = (typeof REVIEW_TIMESERIES_METRICS)[number];

/** O-10 filter-bar scope: whole business, one campaign, or one location. */
export type ReviewAnalyticsScope = "all" | "campaign" | "location";

/** `POST {base}/questionnaire-drafts/{v}/discard` */
export interface DiscardQuestionnaireDraftResponse {
  question_set_version_id: string;
  status: QuestionnaireDraftStatus;
}

/* ------------------------------------------------- Published questionnaire (GAP-4) */
// console/questionnaire_drafts.py :: GET {base}/questionnaire — the LIVE version a
// new collector session would be pinned to right now. Verified against
// docs/BACKEND_REVIEW_COLLECTOR_GAP3_GAP4_GAP5_CHECKPOINT.md §6: always
// `status === "PUBLISHED"`; 404 (not an empty 200) when nothing has been
// published yet. Deliberately leaner than `QuestionnaireDraftResponse` — no
// `generation_provider`/`generation_model`/`generation_input_snapshot`/token
// counts, since those are config-time authoring internals the live-preview
// contract doesn't return.
export interface PublishedQuestionnaireResponse {
  id: string;
  version: number;
  status: QuestionnaireDraftStatus;
  /** true = this business's own override; false = falling back to the niche's
   * global catalog template. Derived server-side from the version's actual
   * parent question set, not merely echoed from the request. */
  is_business_override: boolean;
  published_at: string | null;
  question_count: number;
  questions: QuestionnaireDraftQuestion[];
}

/* --------------------------------------------------- Owner reviews inbox (GAP-3) */
// console/review_inbox.py :: GET /review/reviews + GET /review/feedback. Two
// distinct item shapes for two distinct authoritative tables — see the
// checkpoint §3: the PRIVATE branch never runs the questionnaire, so
// `FeedbackInboxItem` structurally has no services/questionnaire-version
// fields at all (not merely nulled out).

export interface InboxSelectedService {
  service_id: string;
  slug: string;
  name: string;
  question_set_version_id: string;
}

export interface InboxHandoffStatus {
  copied: boolean;
  copied_at: string | null;
  redirected: boolean;
  redirected_at: string | null;
}

/** `GET /review/reviews` — one GOOGLE-branch (4-5 star) item. */
export interface ReviewInboxItem {
  id: string;
  session_id: string;
  campaign_id: string;
  location_id: string;
  rating: number;
  /** the live `ReviewSession.state` at read time, e.g. "REVIEW_COLLECTED" */
  submission_status: string;
  /** current attempt's status; `null` if generation was never attempted */
  generation_status: "SUCCEEDED" | "FAILED" | null;
  generated_text: string | null;
  edited_text: string | null;
  services_selected: InboxSelectedService[];
  google_redirect: InboxHandoffStatus;
  created_at: string;
}

/** `GET /review/feedback` — one PRIVATE-branch (1-3 star) item. */
export interface FeedbackInboxItem {
  id: string;
  session_id: string;
  campaign_id: string;
  location_id: string;
  rating: number;
  submission_status: string;
  feedback_text: string;
  created_at: string;
}

/**
 * Shared query shape for both inbox endpoints. `rating` is intentionally a
 * plain `number` here (not narrowed to 4|5 or 1|3) — the two endpoints
 * enforce their own domain server-side (422 outside 4-5 / 1-3 respectively);
 * narrowing it here would just duplicate that check with a second place to
 * keep in sync.
 */
export interface ReviewInboxQuery {
  business_id: string;
  campaign_id?: string;
  location_id?: string;
  rating?: number;
  date_from?: string;
  date_to?: string;
  page?: number;
  page_size?: number;
}

/** `{page, page_size, total}` from the envelope's `metadata` — see
 * `apiRequestWithMeta`. `total` is the only field the inbox UI actually needs
 * (to compute "has a next page"); `page`/`page_size` echo the request. */
export interface PageMeta {
  page: number;
  page_size: number;
  total: number;
}

export interface PagedResult<T> {
  items: T[];
  meta: PageMeta;
}

/* ------------------------------------------------------ Niche catalog (GAP-5) */
// console/catalog.py :: GET /review/catalog — replaces the free-form niche_id
// workflow. Ids returned here are exactly `Niche.id` / `Service.id`, verified
// (checkpoint §9) to be the same ids `BusinessUpdateInput.niche_id` and
// `SetBusinessServicesInput.enabled_service_ids` already accept — no mapping.

export interface CatalogServiceItem {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  position: number;
  is_active: boolean;
}

export interface CatalogNicheItem {
  id: string;
  slug: string;
  name: string;
  is_active: boolean;
  services: CatalogServiceItem[];
}

export interface CatalogResponse {
  niches: CatalogNicheItem[];
}

/* ------------------------------------------------------ Owner analytics (RC-6) */
// console/analytics.py — read-only, content-free (counts / categories / ratios /
// ISO dates only). Common query: business_id (required) + optional scope + period.

/**
 * The audit does not enumerate the allowed `period` presets, so this stays a
 * `string`. Default is `last_7_days`; the server rejects ranges > 366 days with
 * 422 (`review_analytics_max_range_days`).
 */
export interface ReviewAnalyticsQuery {
  business_id: string;
  campaign_id?: string;
  location_id?: string;
  period?: string;
  date_from?: string;
  date_to?: string;
}

/** `GET /review/analytics/timeseries` also needs a metric. */
export interface ReviewAnalyticsTimeseriesQuery extends ReviewAnalyticsQuery {
  /**
   * Must be a member of review-service `TIMESERIES_METRICS` or the call 422s
   * with a message that lists the valid metrics (audit §3.2).
   */
  metric: string;
}

export interface ReviewAnalyticsConversion {
  numerator: number;
  denominator: number;
  /** FRONTEND-4: verified `float | None` — `_pct()` returns `None` when the
   * denominator is 0 (review-service analytics_service.py). Was `number`. */
  pct: number | null;
}

export interface ReviewAnalyticsOverview {
  date_from: string;
  date_to: string;
  campaigns_in_scope: number;
  totals: Record<string, number>;
  conversions: Record<string, ReviewAnalyticsConversion>;
  deltas_vs_previous_period: Record<string, number | null>;
}

export interface ReviewAnalyticsFunnelStage {
  key: string;
  label: string;
  count: number;
  /** FRONTEND-4: verified `float | None` (null on the first stage / zero base). */
  step_conversion_pct: number | null;
}

export interface ReviewAnalyticsFunnel {
  date_from: string;
  date_to: string;
  stages: ReviewAnalyticsFunnelStage[];
  /** FRONTEND-4: verified `float | None`. */
  overall_conversion_pct: number | null;
}

export interface ReviewAnalyticsCampaignRow {
  campaign_id: string;
  campaign_name: string;
  campaign_type: CampaignType;
  is_active: boolean;
  sessions_started: number;
  questionnaire_completed: number;
  reviews_collected: number;
  reviews_generated: number;
  reviews_copied: number;
  google_redirects: number;
  /** FRONTEND-4: verified `float | None`. */
  redirect_conversion_pct: number | null;
}

export interface ReviewAnalyticsCampaigns {
  date_from: string;
  date_to: string;
  campaigns: ReviewAnalyticsCampaignRow[];
}

export interface ReviewAnalyticsTimeseriesPoint {
  date: string;
  value: number;
}

export interface ReviewAnalyticsTimeseries {
  metric: string;
  granularity: string;
  date_from: string;
  date_to: string;
  points: ReviewAnalyticsTimeseriesPoint[];
}

export interface ReviewAnalyticsRatings {
  date_from: string;
  date_to: string;
  /** BE `dict[str, int]` keyed by the rating string; may omit buckets with no data. */
  distribution: Record<string, number>;
  total: number;
  positive: number;
  negative: number;
  /** FRONTEND-4: verified `float | None` (null when `total === 0`). */
  positive_pct: number | null;
  /** FRONTEND-4: verified `float | None`. */
  average: number | null;
}

export interface ReviewAnalyticsServiceRow {
  service_id: string;
  service_slug: string;
  service_name: string;
  times_selected: number;
  sessions_completed: number;
  reviews_generated: number;
  reviews_copied: number;
}

export interface ReviewAnalyticsServices {
  date_from: string;
  date_to: string;
  services: ReviewAnalyticsServiceRow[];
}

/** Discriminator used by `qk.reviewAnalytics(...)` and the analytics screen tabs. */
export type ReviewAnalyticsKind =
  | "overview"
  | "funnel"
  | "campaigns"
  | "timeseries"
  | "ratings"
  | "services";
