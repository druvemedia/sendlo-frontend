/**
 * Task 16 business analytics. Mirrors the backend contract in docs/frontend-integration/16-business-analytics.md
 * (sendlo-backend). The rule behind these types: a number is present only when it is real. `current: null` always comes
 * with a `state` that says why, and is never shown as 0.
 */

export const BUSINESS_PERIODS = ["today", "yesterday", "last_7_days", "last_30_days", "this_month", "last_month", "custom"] as const;
export type BusinessPeriod = (typeof BUSINESS_PERIODS)[number];

export type CompareWith = "previous" | "year";
export type MetricSource = "google" | "sendlo" | "instagram";
export type MetricUnit = "count" | "percent" | "rating" | "minutes";
export type MetricState =
  | "ok"
  | "partial"
  | "not_reported"
  | "not_connected"
  | "reconnect_required"
  | "not_synced_yet"
  | "unavailable";
export type ChangeState = "up" | "down" | "no_change" | "new" | "not_enough_history" | "unavailable";

export interface PeriodOut {
  from: string;
  to: string;
  partial: boolean;
}

export interface AnalyticsTrendPoint {
  date: string;
  /** null: nothing is known for this day. It does not mean 0. */
  value: number | null;
}

export interface AnalyticsMetric {
  metric: string;
  source: MetricSource;
  unit: MetricUnit;
  state: MetricState;
  current: number | null;
  previous: number | null;
  difference: number | null;
  /** Only for counts, and only when `previous` isn't 0. */
  change_pct: number | null;
  change_state: ChangeState;
  period: PeriodOut | null;
  compared: PeriodOut | null;
  note: string | null;
  data_through: string | null;
  synced_at: string | null;
  trend: AnalyticsTrendPoint[];
  compared_trend: AnalyticsTrendPoint[];
}

export interface AnalyticsRange {
  period: BusinessPeriod;
  dateFrom?: string;
  dateTo?: string;
  compare: CompareWith;
}

/* ------------------------------------------------------------------ gmb-service */

export interface AnalyticsLocation {
  id: string;
  name: string | null;
  address: string | null;
  account_id: string;
  time_zone: string;
  time_zone_is_default: boolean;
  connection: "connected" | "reconnect_required";
  performance: { state: MetricState; reason: string | null; data_through: string | null; synced_at: string | null; stale: boolean };
  reviews: { state: MetricState; synced_at: string | null; total_reviews: number | null; average_rating: number | null };
}

export interface AnalyticsLocations {
  accounts: { total: number; connected: number };
  disabled_locations: number;
  google_performance_enabled: boolean;
  locations: AnalyticsLocation[];
}

export type GoogleMetricKey =
  | "impressions"
  | "impressions_search"
  | "impressions_maps"
  | "impressions_mobile"
  | "impressions_desktop"
  | "customer_actions"
  | "call_clicks"
  | "direction_requests"
  | "website_clicks"
  | "bookings"
  | "menu_clicks"
  | "message_clicks";

export interface AnalyticsCoverage {
  included: number;
  total: number;
  missing: Array<{ location_id: string; name: string | null; state: MetricState; reason: string | null }>;
}

export interface GooglePerformance {
  metrics: Record<GoogleMetricKey, AnalyticsMetric>;
  coverage: AnalyticsCoverage;
  data_through: string | null;
  notes: string[];
}

export interface GoogleKeywords {
  source: "google";
  state: MetricState;
  month: string | null;
  available_months: string[];
  total: number;
  keywords: Array<{
    keyword: string;
    impressions: number | null;
    /** Google only says "fewer than this" for rare searches. */
    fewer_than: number | null;
    previous: number | null;
    difference: number | null;
  }>;
  locations_included: number;
  locations_total: number;
}

export interface ReviewsAnalytics {
  metrics: Record<"new_reviews" | "average_rating_new" | "response_rate" | "median_response_minutes", AnalyticsMetric>;
  totals: {
    source: "google";
    state: MetricState;
    total_reviews: number | null;
    average_rating: number | null;
    locations_with_total: number;
    synced_at: string | null;
  };
  distribution: { ratings: Record<string, number>; based_on: number; complete: boolean };
  unanswered: { count: number | null; by_location: Array<{ location_id: string; name: string | null; count: number }> };
}

export interface PostsAnalytics {
  metrics: Record<"posts_published" | "posts_failed" | "publish_success_rate", AnalyticsMetric>;
  scheduled: { count: number; next_at: string | null };
  last_published_at: string | null;
  per_post_metrics: "not_reported";
}

export interface GmbAutomationAnalytics {
  metrics: Record<
    "auto_replies_published" | "approved_replies_published" | "auto_replies_failed" | "auto_posts_published",
    AnalyticsMetric
  >;
  active_post_series: number;
  locations: Array<{ location_id: string; name: string | null; reply_mode: string | null; post_mode: string | null }>;
}

export type LocationMetricKey =
  | "impressions"
  | "customer_actions"
  | "call_clicks"
  | "direction_requests"
  | "website_clicks"
  | "new_reviews"
  | "response_rate"
  | "posts_published";

export interface LocationComparison {
  locations: Array<{
    location: AnalyticsLocation;
    metrics: Record<LocationMetricKey, AnalyticsMetric>;
    unanswered_reviews: number | null;
  }>;
  data_through: string | null;
  coverage: AnalyticsCoverage;
}

export interface AnalyticsInsight {
  code: string;
  severity: "attention" | "info" | "positive";
  title: string;
  detail: string;
  section: "google" | "reviews" | "posts" | "locations";
  location_id: string | null;
  metric: string | null;
  current: number | null;
  previous: number | null;
  change_pct: number | null;
  period: PeriodOut | null;
  compared: PeriodOut | null;
}

/* --------------------------------------------------------------- review-service */

export interface QrCampaignRow {
  campaign_id: string;
  name: string;
  type: string;
  is_active: boolean;
  location_id: string;
  location_name: string;
  gmb_location_id: string | null;
  business_id: string;
  business_name: string;
  opens: number;
  previous_opens: number | null;
  ratings_given: number;
  continued_to_google: number;
  continue_rate: number | null;
}

export interface QrSummary {
  time_zone: string;
  metrics: Record<"opens" | "ratings_given" | "reviews_generated" | "continued_to_google" | "continue_rate", AnalyticsMetric>;
  /** null without a campaign. `not_recorded` includes QR codes printed before scans were marked. */
  sources: { qr: number; link: number; not_recorded: number } | null;
  campaigns: QrCampaignRow[];
  top_campaign: { campaign_id: string; name: string; opens: number } | null;
  /** Always false: nobody can see whether a customer really posted the review. */
  google_posting_known: false;
}

/* ------------------------------------------------------------ analytics-service */

export interface InstagramAutomationSummary {
  time_zone: "UTC";
  data_through: string | null;
  recorded_since: string | null;
  last_activity_on: string | null;
  metrics: Record<
    "automations_run" | "messages_sent" | "workflows_completed" | "workflows_failed" | "completion_rate" | "followers",
    AnalyticsMetric
  >;
}
