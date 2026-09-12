"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { ArrowLeft, BarChart3 } from "lucide-react";
import { ButtonLink } from "@/components/reviews/button-link";
import { ReviewEmptyState, ReviewErrorState, ReviewLoading } from "@/components/reviews/review-states";
import { AnalyticsFilterBar } from "@/components/reviews/analytics-filter-bar";
import {
  CampaignsTab,
  FunnelTab,
  OverviewTab,
  RatingsTab,
  ServicesTab,
} from "@/components/reviews/analytics-panels";
import { TrendsTab } from "@/components/reviews/analytics-trends";
import { cn } from "@/lib/utils";
import { useReviewBusiness } from "@/hooks/review/useReviewBusinesses";
import { analyticsRangeError, type AnalyticsFilters } from "@/hooks/review/useReviewAnalytics";
import { ANALYTICS_TABS, useAnalyticsParams, type AnalyticsTab } from "@/components/reviews/use-analytics-params";

const TAB_LABEL: Record<AnalyticsTab, string> = {
  overview: "Overview",
  funnel: "Funnel",
  campaigns: "Campaigns",
  trends: "Trends",
  ratings: "Ratings",
  services: "Services",
};

/** O-10 — the `/reviews/analytics` screen. Content-free RC-6 analytics. */
export function AnalyticsView() {
  const { businessId, tab, filters: urlFilters, period, dateFrom, dateTo, go } = useAnalyticsParams();
  const business = useReviewBusiness(businessId);

  // Custom-range dates are held locally so validation is instant and immune to
  // the async URL round-trip (two rapid `go()` writes would otherwise race).
  // Seeded from the URL and re-seeded whenever the URL dates change externally.
  const [from, setFrom] = useState(dateFrom ?? "");
  const [to, setTo] = useState(dateTo ?? "");
  useEffect(() => setFrom(dateFrom ?? ""), [dateFrom]);
  useEffect(() => setTo(dateTo ?? ""), [dateTo]);

  const filters: AnalyticsFilters =
    period === "custom" ? { ...urlFilters, dateFrom: from || undefined, dateTo: to || undefined } : urlFilters;
  const rangeError = analyticsRangeError({ period, dateFrom: from, dateTo: to });

  if (!businessId) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-10 sm:px-7">
        <ReviewEmptyState
          icon={BarChart3}
          title="Pick a business"
          message="Open analytics from a business in your Reviews workspace."
          action={<ButtonLink href="/reviews">Go to Reviews</ButtonLink>}
        />
      </div>
    );
  }

  function onTablistKey(e: KeyboardEvent<HTMLDivElement>) {
    const i = ANALYTICS_TABS.indexOf(tab);
    let next: AnalyticsTab | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown")
      next = ANALYTICS_TABS[(i + 1) % ANALYTICS_TABS.length];
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp")
      next = ANALYTICS_TABS[(i - 1 + ANALYTICS_TABS.length) % ANALYTICS_TABS.length];
    else if (e.key === "Home") next = ANALYTICS_TABS[0];
    else if (e.key === "End") next = ANALYTICS_TABS[ANALYTICS_TABS.length - 1];
    if (next) {
      e.preventDefault();
      go({ tab: next });
      document.getElementById(`an-tab-${next}`)?.focus();
    }
  }

  return (
    <div className="mx-auto max-w-[1080px] px-5 pb-16 pt-5 sm:px-7">
      <ButtonLink href={`/reviews?business=${businessId}&section=overview`} variant="ghost" size="sm">
        <ArrowLeft className="size-4" aria-hidden="true" /> Back to workspace
      </ButtonLink>

      <h1 className="mt-3 text-lg font-semibold tracking-tight">
        Analytics
        {business.data ? ` — ${business.data.name}` : ""}
      </h1>
      <p className="mt-1 text-xs text-muted-foreground">
        Counts and rates only — no customer names or review text are shown or stored here.
      </p>

      {business.isError ? (
        <div className="mt-4">
          <ReviewErrorState error={business.error} onRetry={() => business.refetch()} />
        </div>
      ) : business.isPending ? (
        <div className="mt-4">
          <ReviewLoading rows={2} label="Loading business" />
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <AnalyticsFilterBar
            businessId={businessId}
            from={from}
            to={to}
            onFromChange={(v) => {
              setFrom(v);
              go({ from: v || null });
            }}
            onToChange={(v) => {
              setTo(v);
              go({ to: v || null });
            }}
            rangeError={rangeError}
          />

          <div
            role="tablist"
            aria-label="Analytics views"
            onKeyDown={onTablistKey}
            className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-secondary p-1"
          >
            {ANALYTICS_TABS.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                id={`an-tab-${t}`}
                aria-selected={t === tab}
                aria-controls="an-tabpanel"
                tabIndex={t === tab ? 0 : -1}
                onClick={() => go({ tab: t })}
                className={cn(
                  "shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
                  t === tab
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {TAB_LABEL[t]}
              </button>
            ))}
          </div>

          {/* Only the active tab's component mounts, so hidden tabs never fetch.
              An invalid custom range short-circuits every tab (no doomed request). */}
          <div
            id="an-tabpanel"
            role="tabpanel"
            aria-labelledby={`an-tab-${tab}`}
            tabIndex={0}
            className="pt-1 outline-none"
          >
            {rangeError ? (
              <div className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
                Adjust the date range to see analytics.
              </div>
            ) : (
              <>
                {tab === "overview" && <OverviewTab filters={filters} enabled />}
                {tab === "funnel" && <FunnelTab filters={filters} enabled />}
                {tab === "campaigns" && <CampaignsTab filters={filters} enabled />}
                {tab === "trends" && <TrendsTab filters={filters} enabled />}
                {tab === "ratings" && <RatingsTab filters={filters} enabled />}
                {tab === "services" && <ServicesTab filters={filters} enabled />}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
