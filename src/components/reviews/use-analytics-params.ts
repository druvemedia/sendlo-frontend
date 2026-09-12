"use client";

import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { AnalyticsFilters } from "@/hooks/review/useReviewAnalytics";
import type { ReviewAnalyticsScope, ReviewTimeseriesMetric } from "@/types/review";
import { REVIEW_TIMESERIES_METRICS } from "@/types/review";

export const ANALYTICS_TABS = [
  "overview",
  "funnel",
  "campaigns",
  "trends",
  "ratings",
  "services",
] as const;
export type AnalyticsTab = (typeof ANALYTICS_TABS)[number];

export const ANALYTICS_PERIODS = [
  "today",
  "yesterday",
  "last_7_days",
  "last_30_days",
  "this_week",
  "last_week",
  "this_month",
  "last_month",
  "custom",
] as const;
export type AnalyticsPeriod = (typeof ANALYTICS_PERIODS)[number];

const SCOPES: ReviewAnalyticsScope[] = ["all", "campaign", "location"];

/**
 * O-10 `/reviews/analytics` URL state (`?business=&tab=&scope=&scopeId=&period=
 * &from=&to=&metric=`). Kept in the query string so filters are shareable and
 * survive refresh, mirroring the `/reviews` workspace model.
 */
export function useAnalyticsParams() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const businessId = params.get("business") ?? undefined;

  const rawTab = params.get("tab") ?? "overview";
  const tab: AnalyticsTab = (ANALYTICS_TABS as readonly string[]).includes(rawTab)
    ? (rawTab as AnalyticsTab)
    : "overview";

  const rawScope = params.get("scope") ?? "all";
  const scope: ReviewAnalyticsScope = SCOPES.includes(rawScope as ReviewAnalyticsScope)
    ? (rawScope as ReviewAnalyticsScope)
    : "all";
  const scopeId = params.get("scopeId") ?? undefined;

  const rawPeriod = params.get("period") ?? "last_7_days";
  const period: AnalyticsPeriod = (ANALYTICS_PERIODS as readonly string[]).includes(rawPeriod)
    ? (rawPeriod as AnalyticsPeriod)
    : "last_7_days";
  const dateFrom = params.get("from") ?? undefined;
  const dateTo = params.get("to") ?? undefined;

  const rawMetric = params.get("metric") ?? REVIEW_TIMESERIES_METRICS[0];
  const metric: ReviewTimeseriesMetric = (REVIEW_TIMESERIES_METRICS as readonly string[]).includes(
    rawMetric,
  )
    ? (rawMetric as ReviewTimeseriesMetric)
    : REVIEW_TIMESERIES_METRICS[0];

  const filters: AnalyticsFilters = {
    businessId: businessId ?? "",
    scope: scope === "all" ? "all" : scopeId ? scope : "all",
    scopeId: scope === "all" ? undefined : scopeId,
    period,
    dateFrom,
    dateTo,
  };

  const buildHref = useCallback(
    (
      next: Partial<{
        tab: AnalyticsTab;
        scope: ReviewAnalyticsScope;
        scopeId: string | null;
        period: AnalyticsPeriod;
        from: string | null;
        to: string | null;
        metric: ReviewTimeseriesMetric;
      }>,
    ) => {
      const sp = new URLSearchParams(params.toString());
      if (next.tab !== undefined) sp.set("tab", next.tab);
      if (next.metric !== undefined) sp.set("metric", next.metric);
      if (next.period !== undefined) sp.set("period", next.period);
      if (next.scope !== undefined) {
        sp.set("scope", next.scope);
        if (next.scope === "all") {
          sp.delete("scopeId");
        }
      }
      if (next.scopeId === null) sp.delete("scopeId");
      else if (next.scopeId !== undefined) sp.set("scopeId", next.scopeId);
      if (next.from === null) sp.delete("from");
      else if (next.from !== undefined) sp.set("from", next.from);
      if (next.to === null) sp.delete("to");
      else if (next.to !== undefined) sp.set("to", next.to);
      // Leaving custom clears the explicit dates.
      if (next.period !== undefined && next.period !== "custom") {
        sp.delete("from");
        sp.delete("to");
      }
      const qs = sp.toString();
      return qs ? `${pathname}?${qs}` : pathname;
    },
    [params, pathname],
  );

  const go = useCallback(
    (next: Parameters<typeof buildHref>[0]) => router.replace(buildHref(next), { scroll: false }),
    [buildHref, router],
  );

  return { businessId, tab, scope, scopeId, period, dateFrom, dateTo, metric, filters, buildHref, go };
}
