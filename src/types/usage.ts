// docs/frontend-integration/10-usage-service.md — only these 4 "usage" (billing-period) metrics are
// ever readable via API. The 5 "resource" (point-in-time count) metrics have no summary endpoint;
// derive those from list-endpoint lengths vs GET /plans/current's limits (see billing-usage-panel.tsx).
export type UsageMetric = "monthly_messages" | "monthly_dm" | "monthly_comments" | "automation_runs";

export interface UsageMetricSummary {
  metric: UsageMetric;
  label: string;
  unit: string;
  used: number;
  limit: number; // -1 = unlimited, never null
  remaining: number; // -1 = unlimited; otherwise max(limit - used, 0), pre-computed server-side
  period_start: string; // ISO 8601 — always the 1st of the current UTC month
  period_end: string; // ISO 8601 — always the 1st of next UTC month
}

// GET /usage — always exactly these 4 entries, never empty/404 even for a brand-new user.
export type UsageSummaryResponse = UsageMetricSummary[];
