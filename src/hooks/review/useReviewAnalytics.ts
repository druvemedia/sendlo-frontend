"use client";

import { useQuery } from "@tanstack/react-query";
import { review } from "@/api/review";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type {
  ReviewAnalyticsCampaigns,
  ReviewAnalyticsFunnel,
  ReviewAnalyticsOverview,
  ReviewAnalyticsQuery,
  ReviewAnalyticsRatings,
  ReviewAnalyticsScope,
  ReviewAnalyticsServices,
  ReviewAnalyticsTimeseries,
  ReviewTimeseriesMetric,
} from "@/types/review";

/**
 * O-10 — RC-6 owner analytics (`GET /review/analytics/*`). Verified against
 * review-service `app/api/v1/console/analytics.py` + `app/schemas/analytics.py`:
 *  - `business_id` required; optional `campaign_id` / `location_id` scope;
 *    `period` preset (default `last_7_days`) or `period=custom` + `date_from`/`date_to`.
 *  - server rejects a range > `review_analytics_max_range_days` (**366**) with a
 *    422 whose message is `"Date range must be 366 days or fewer"`.
 *  - `/timeseries` requires `metric` ∈ REVIEW_TIMESERIES_METRICS or 422s with a
 *    message listing the valid values.
 *  - `/campaigns` takes only `location_id` scope (no `campaign_id`).
 *
 * TIMESERIES_METRICS handling: a **doc-synced constant**
 * (`REVIEW_TIMESERIES_METRICS` in `types/review.ts`) drives the metric `<select>`,
 * so a bad value is never sent; a unit test pins the constant to the backend
 * frozenset. Chosen over fetch-and-parse-the-422 to avoid a deliberately-failing
 * request on every analytics mount.
 */

export const ANALYTICS_MAX_RANGE_DAYS = 366;

export interface AnalyticsFilters {
  businessId: string;
  scope: ReviewAnalyticsScope;
  /** campaign id when scope==="campaign", location id when scope==="location". */
  scopeId?: string;
  period: string;
  dateFrom?: string;
  dateTo?: string;
}

/** Inclusive day count between two ISO dates, or null if either is missing/invalid. */
export function rangeDays(from?: string, to?: string): number | null {
  if (!from || !to) return null;
  const a = Date.parse(from);
  const b = Date.parse(to);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.floor((b - a) / 86_400_000) + 1;
}

/**
 * Client-side pre-flight for the filter bar — mirrors the server's period rules so
 * we can show the message without a doomed request. Returns a user-facing string
 * or `null` when the range is acceptable.
 */
export function analyticsRangeError(f: Pick<AnalyticsFilters, "period" | "dateFrom" | "dateTo">): string | null {
  if (f.period !== "custom") return null;
  if (!f.dateFrom || !f.dateTo) return "Pick both a start and end date for a custom range.";
  const days = rangeDays(f.dateFrom, f.dateTo);
  if (days === null) return "Enter valid start and end dates.";
  if (days <= 0) return "The start date must be on or before the end date.";
  if (days > ANALYTICS_MAX_RANGE_DAYS) return `Date range must be ${ANALYTICS_MAX_RANGE_DAYS} days or fewer`;
  return null;
}

function toApiQuery(f: AnalyticsFilters): ReviewAnalyticsQuery {
  return {
    business_id: f.businessId,
    campaign_id: f.scope === "campaign" ? f.scopeId : undefined,
    location_id: f.scope === "location" ? f.scopeId : undefined,
    period: f.period,
    date_from: f.period === "custom" ? f.dateFrom : undefined,
    date_to: f.period === "custom" ? f.dateTo : undefined,
  };
}

function scopeKey(f: AnalyticsFilters): string {
  return f.scope === "all" ? "all" : `${f.scope}:${f.scopeId ?? ""}`;
}

type Kind = "overview" | "funnel" | "campaigns" | "ratings" | "services";

function useAnalytics<T>(kind: Kind, f: AnalyticsFilters, opts?: { enabled?: boolean }) {
  const status = useAuthStore((s) => s.status);
  const q = toApiQuery(f);
  return useQuery<T>({
    queryKey: qk.reviewAnalytics(kind, f.businessId, scopeKey(f), f.period, f.dateFrom, f.dateTo),
    queryFn: () => {
      switch (kind) {
        case "overview":
          return review.analyticsOverview(q) as Promise<T>;
        case "funnel":
          return review.analyticsFunnel(q) as Promise<T>;
        case "campaigns":
          return review.analyticsCampaigns(q) as Promise<T>;
        case "ratings":
          return review.analyticsRatings(q) as Promise<T>;
        case "services":
          return review.analyticsServices(q) as Promise<T>;
      }
    },
    enabled:
      status === "authenticated" &&
      !!f.businessId &&
      (opts?.enabled ?? true) &&
      !analyticsRangeError(f),
    staleTime: 60_000,
    retry: 1,
  });
}

export const useAnalyticsOverview = (f: AnalyticsFilters, opts?: { enabled?: boolean }) =>
  useAnalytics<ReviewAnalyticsOverview>("overview", f, opts);
export const useAnalyticsFunnel = (f: AnalyticsFilters, opts?: { enabled?: boolean }) =>
  useAnalytics<ReviewAnalyticsFunnel>("funnel", f, opts);
export const useAnalyticsCampaigns = (f: AnalyticsFilters, opts?: { enabled?: boolean }) =>
  useAnalytics<ReviewAnalyticsCampaigns>("campaigns", f, opts);
export const useAnalyticsRatings = (f: AnalyticsFilters, opts?: { enabled?: boolean }) =>
  useAnalytics<ReviewAnalyticsRatings>("ratings", f, opts);
export const useAnalyticsServices = (f: AnalyticsFilters, opts?: { enabled?: boolean }) =>
  useAnalytics<ReviewAnalyticsServices>("services", f, opts);

export function useAnalyticsTimeseries(
  f: AnalyticsFilters,
  metric: ReviewTimeseriesMetric,
  opts?: { enabled?: boolean },
) {
  const status = useAuthStore((s) => s.status);
  return useQuery<ReviewAnalyticsTimeseries>({
    queryKey: qk.reviewAnalytics(
      "timeseries",
      f.businessId,
      scopeKey(f),
      f.period,
      f.dateFrom,
      f.dateTo,
      metric,
    ),
    queryFn: () => review.analyticsTimeseries({ ...toApiQuery(f), metric }),
    enabled:
      status === "authenticated" &&
      !!f.businessId &&
      (opts?.enabled ?? true) &&
      !analyticsRangeError(f),
    staleTime: 60_000,
    retry: 1,
  });
}
