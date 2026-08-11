export type Period =
  | "today"
  | "yesterday"
  | "last_7_days"
  | "last_30_days"
  | "this_week"
  | "last_week"
  | "this_month"
  | "last_month"
  | "custom";

export interface MetricBlock {
  value: number | null;
  previous_period: number | null;
  growth_pct: number | null; // null = render "New"/"—", never 0%
}

export interface TrendPoint {
  date: string;
  value: number;
} // one per calendar day, zero-filled, never sparse

export interface OverviewResponse {
  messages_sent: MetricBlock;
  automation_executions: MetricBlock;
  workflow_completions: MetricBlock;
  workflow_failures: MetricBlock;
  followers_count: MetricBlock; // gauge — latest-in-period value, never summed
  media_count: MetricBlock; // gauge
  workflow_completion_rate_pct: number | null;
}

export interface ChannelAccountBreakdown {
  channel_account_id: string;
  value: number;
}

export interface MessagingResponse {
  messages_sent: MetricBlock;
  trend: TrendPoint[];
  by_channel_account: ChannelAccountBreakdown[]; // [] when channel_account_id filter is set
}

export interface EngagementResponse {
  automation_executions: MetricBlock;
  workflow_completions: MetricBlock;
  workflow_failures: MetricBlock;
  trend: TrendPoint[]; // automation_executions only
}

export interface AutomationAnalyticsResponse {
  workflow_completions: number; // bare number here — NOT a MetricBlock, unlike every other endpoint
  workflow_failures: number;
  completion_rate_pct: number | null;
  trend_completions: TrendPoint[];
  trend_failures: TrendPoint[];
}

export interface FollowersResponse {
  current_followers: number | null; // null = no data point yet, render an empty state not 0
  followers_gained: number | null;
  growth_pct: number | null; // earliest-vs-latest IN period — different basis than every other endpoint
  trend: TrendPoint[];
  by_channel_account: ChannelAccountBreakdown[];
}

export interface ContentResponse {
  automation_executions: number;
  workflow_completions: number;
  by_channel_account: ChannelAccountBreakdown[]; // aggregate only, no per-post rank
}

export interface ConversionsResponse {
  automations_triggered: number;
  messages_sent: number;
  trigger_to_send_rate_pct: number | null; // shallow 2-stage funnel, no click-level step
}

export interface MetricDefinition {
  name: string;
  description: string;
  formula: string;
  source: string;
  dimensions: string[];
  aggregation: "count" | "sum" | "gauge" | "ratio" | "distinct_count";
  update_frequency: string;
  audience: "admin" | "creator" | "both"; // MUST filter out "admin" before rendering creator-facing UI
}
export type MetricDefinitions = Record<string, MetricDefinition>;

// POST /api/v1/analytics/events — exactly these nine event_name values are accepted; anything else
// rejects the WHOLE batch with 422.
export type ClientEventName =
  | "screen_view"
  | "feature_opened"
  | "button_clicked"
  | "onboarding_started"
  | "onboarding_completed"
  | "settings_changed"
  | "checkout_started"
  | "analytics_page_opened"
  | "filter_used";

export interface ClientEventIn {
  event_name: ClientEventName;
  occurred_at?: string; // ISO 8601; defaults server-side to receipt time if omitted
  platform: "web" | "ios" | "android";
  properties?: Record<string, unknown>;
}
export interface ClientEventBatchIn {
  events: ClientEventIn[];
} // max 50 per request
export interface ClientEventBatchResponse {
  accepted: number;
  stored: number;
}

// --- Request input types ---
export interface AnalyticsPeriodParams {
  period: Period;
  date_from?: string; // YYYY-MM-DD, required with date_to only when period === "custom"
  date_to?: string;
}
export interface AnalyticsMessagingParams extends AnalyticsPeriodParams {
  channel_account_id?: string;
}
