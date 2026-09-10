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
   * uuid. BACKEND GAP-5: there is no `GET /review/niches` catalog endpoint, so
   * the console has no way to *discover* valid niche ids — the owner must supply
   * one manually. Do NOT stub a niche list (audit §4, GAP-5).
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
  generation_input_snapshot: Record<string, unknown>;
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
  published_at: string;
  previous_version_id: string | null;
}

/** `POST {base}/questionnaire-drafts/{v}/discard` */
export interface DiscardQuestionnaireDraftResponse {
  question_set_version_id: string;
  status: QuestionnaireDraftStatus;
}

/*
 * BACKEND GAP-4: there is no non-draft, session-free "current published
 * questionnaire" read endpoint for the owner preview. Not modelled here.
 */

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
  pct: number;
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
  step_conversion_pct: number;
}

export interface ReviewAnalyticsFunnel {
  date_from: string;
  date_to: string;
  stages: ReviewAnalyticsFunnelStage[];
  overall_conversion_pct: number;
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
  redirect_conversion_pct: number;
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
  distribution: Record<"1" | "2" | "3" | "4" | "5", number>;
  total: number;
  positive: number;
  negative: number;
  positive_pct: number;
  average: number;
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
