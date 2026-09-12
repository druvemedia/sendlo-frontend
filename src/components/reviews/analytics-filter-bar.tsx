"use client";

import { useReviewLocations } from "@/hooks/review/useReviewLocations";
import { useAnalyticsCampaigns } from "@/hooks/review/useReviewAnalytics";
import {
  ANALYTICS_PERIODS,
  useAnalyticsParams,
  type AnalyticsPeriod,
} from "@/components/reviews/use-analytics-params";
import type { ReviewAnalyticsScope } from "@/types/review";

const PERIOD_LABEL: Record<AnalyticsPeriod, string> = {
  today: "Today",
  yesterday: "Yesterday",
  last_7_days: "Last 7 days",
  last_30_days: "Last 30 days",
  this_week: "This week",
  last_week: "Last week",
  this_month: "This month",
  last_month: "Last month",
  custom: "Custom range",
};

const SELECT_CLASS =
  "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

/**
 * O-10 filter bar. `period` / `scope` / `scopeId` are single-write and live in
 * the URL. The two custom-range dates are **controlled by the parent**
 * (`AnalyticsView`) so a > 366-day range is validated from a single source of
 * truth the instant either date changes — independent of the async URL round-trip.
 */
export function AnalyticsFilterBar({
  businessId,
  from,
  to,
  onFromChange,
  onToChange,
  rangeError,
}: {
  businessId: string;
  from: string;
  to: string;
  onFromChange: (v: string) => void;
  onToChange: (v: string) => void;
  rangeError: string | null;
}) {
  const { scope, scopeId, period, go } = useAnalyticsParams();

  const locations = useReviewLocations(scope === "location" ? businessId : undefined);
  const campaigns = useAnalyticsCampaigns(
    { businessId, scope: "all", period: "last_30_days" },
    { enabled: scope === "campaign" },
  );

  return (
    <div className="rounded-2xl border border-border bg-card p-3.5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor="an-period" className="block text-xs font-medium text-muted-foreground">
            Period
          </label>
          <select
            id="an-period"
            className={`${SELECT_CLASS} mt-1`}
            value={period}
            onChange={(e) => go({ period: e.target.value as AnalyticsPeriod })}
          >
            {ANALYTICS_PERIODS.map((p) => (
              <option key={p} value={p}>
                {PERIOD_LABEL[p]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="an-scope" className="block text-xs font-medium text-muted-foreground">
            Scope
          </label>
          <select
            id="an-scope"
            className={`${SELECT_CLASS} mt-1`}
            value={scope}
            onChange={(e) => go({ scope: e.target.value as ReviewAnalyticsScope, scopeId: null })}
          >
            <option value="all">Whole business</option>
            <option value="campaign">By campaign</option>
            <option value="location">By location</option>
          </select>
        </div>

        {scope === "campaign" && (
          <div>
            <label htmlFor="an-campaign" className="block text-xs font-medium text-muted-foreground">
              Campaign
            </label>
            <select
              id="an-campaign"
              className={`${SELECT_CLASS} mt-1`}
              value={scopeId ?? ""}
              onChange={(e) => go({ scopeId: e.target.value || null })}
            >
              <option value="">All campaigns</option>
              {(campaigns.data?.campaigns ?? []).map((c) => (
                <option key={c.campaign_id} value={c.campaign_id}>
                  {c.campaign_name}
                </option>
              ))}
            </select>
          </div>
        )}

        {scope === "location" && (
          <div>
            <label htmlFor="an-location" className="block text-xs font-medium text-muted-foreground">
              Location
            </label>
            <select
              id="an-location"
              className={`${SELECT_CLASS} mt-1`}
              value={scopeId ?? ""}
              onChange={(e) => go({ scopeId: e.target.value || null })}
            >
              <option value="">All locations</option>
              {(locations.data ?? []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {period === "custom" && (
          <>
            <div>
              <label htmlFor="an-from" className="block text-xs font-medium text-muted-foreground">
                From
              </label>
              <input
                id="an-from"
                type="date"
                className={`${SELECT_CLASS} mt-1`}
                value={from}
                max={to || undefined}
                onChange={(e) => onFromChange(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="an-to" className="block text-xs font-medium text-muted-foreground">
                To
              </label>
              <input
                id="an-to"
                type="date"
                className={`${SELECT_CLASS} mt-1`}
                value={to}
                min={from || undefined}
                onChange={(e) => onToChange(e.target.value)}
              />
            </div>
          </>
        )}
      </div>

      {rangeError && (
        <p role="alert" className="mt-2.5 text-xs text-destructive">
          {rangeError}
        </p>
      )}
    </div>
  );
}
