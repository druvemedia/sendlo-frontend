"use client";

import { useState, type ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import {
  useGooglePerformance,
  useLocationComparison,
  usePostsSection,
  useQrSummary,
  useReviewsSection,
} from "@/hooks/analytics/useBusinessAnalytics";
import { formatMetric, periodLabel, stateCopy } from "@/lib/businessAnalytics";
import { cn } from "@/lib/utils";
import type { AnalyticsMetric, LocationComparison, LocationMetricKey } from "@/types/businessAnalytics";
import { BarList } from "./bars";
import { Card, CardHeader, ChangeBadge, QuerySection, SectionSkeleton, SourceTag } from "./parts";
import type { SectionProps } from "./section-types";

const LOCATION_METRICS: Array<{ key: LocationMetricKey; label: string }> = [
  { key: "impressions", label: "Profile impressions" },
  { key: "customer_actions", label: "Customer actions" },
  { key: "call_clicks", label: "Calls" },
  { key: "direction_requests", label: "Directions" },
  { key: "website_clicks", label: "Website clicks" },
  { key: "new_reviews", label: "New reviews" },
  { key: "response_rate", label: "Reviews replied to" },
  { key: "posts_published", label: "Posts published" },
];

const COLUMNS = "sm:grid-cols-[minmax(0,1.6fr)_repeat(2,minmax(0,1fr))_9rem]";

function GrowthRow({ label, metric }: { label: string; metric: AnalyticsMetric }) {
  const missing = metric.current === null ? stateCopy(metric.state, metric.source).title : null;
  return (
    <li className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3", COLUMNS)}>
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate text-[13.5px] font-medium">{label}</span>
        <SourceTag source={metric.source} />
      </span>
      <span className="text-right text-[14px] font-semibold tabular-nums"><span className="sr-only">Now: </span>{missing ?? formatMetric(metric.current, metric.unit)}</span>
      <span className="text-[12.5px] tabular-nums text-muted-foreground sm:text-right">
        <span className="sm:sr-only">Before: </span>
        {formatMetric(metric.previous, metric.unit)}
      </span>
      <span className="text-right">
        <ChangeBadge metric={metric} />
      </span>
    </li>
  );
}

function GrowthGroup<T>({ query, label, children }: { query: UseQueryResult<T>; label: string; children: (data: T) => ReactNode }) {
  return (
    <QuerySection query={query} label={label} skeleton={<SectionSkeleton cards={0} chart={false} />}>
      {(data) => (
        <ul aria-label={label} className="divide-y divide-border">
          {children(data)}
        </ul>
      )}
    </QuerySection>
  );
}

/** Google's own profile figures; while they're switched off the comparison has reviews and posts only. */
const PROFILE_FIGURES: ReadonlySet<LocationMetricKey> = new Set([
  "impressions", "customer_actions", "call_clicks", "direction_requests", "website_clicks",
]);

function LocationCard({ data, googleFiguresOn }: { data: LocationComparison; googleFiguresOn: boolean }) {
  const shown = googleFiguresOn ? LOCATION_METRICS : LOCATION_METRICS.filter((m) => !PROFILE_FIGURES.has(m.key));
  const [metric, setMetric] = useState<LocationMetricKey>(shown[0].key);
  const rows = [...data.locations].sort((a, b) => (b.metrics[metric].current ?? -1) - (a.metrics[metric].current ?? -1));
  const first = rows[0]?.metrics[metric];
  return (
    <Card aria-label="Location by location">
      <CardHeader
        title="Location by location"
        detail={first?.period ? periodLabel(first.period) : undefined}
        source={first?.source}
        action={
          <select
            aria-label="Figure"
            value={metric}
            onChange={(e) => setMetric(e.target.value as LocationMetricKey)}
            className="h-9 rounded-lg border border-input bg-card px-2 text-[12.5px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            {shown.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        }
      />
      <div className="mt-4">
        <BarList
          label={shown.find((m) => m.key === metric)!.label}
          unit={metric === "response_rate" ? "percent" : "count"}
          bars={rows.map(({ location, metrics }) => ({
            key: location.id,
            label: location.name ?? "Unnamed location",
            value: metrics[metric].current,
            detail: metrics[metric].current === null ? stateCopy(metrics[metric].state, metrics[metric].source).title : undefined,
          }))}
        />
      </div>
      <div
        tabIndex={0}
        role="region"
        aria-label="All figures per location"
        className="mt-6 overflow-x-auto outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        <table className={cn("w-full text-left text-[12.5px] tabular-nums", googleFiguresOn && "min-w-[760px]")}>
          <thead>
            <tr className="text-muted-foreground">
              <th scope="col" className="sticky left-0 bg-card pb-2 pr-3 align-bottom font-medium">
                Location
              </th>
              {shown.map((m) => (
                <th key={m.key} scope="col" className="pb-2 pl-3 text-right align-bottom font-medium">
                  {m.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ location, metrics }) => (
              <tr key={location.id} className="border-t border-border">
                <th scope="row" className="sticky left-0 max-w-40 truncate bg-card py-2.5 pr-3 text-[13px] font-medium">
                  {location.name ?? "Unnamed location"}
                </th>
                {shown.map((m) => (
                  <td key={m.key} className="py-2.5 pl-3 text-right">
                    {formatMetric(metrics[m.key].current, metrics[m.key].unit)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Dates({ label, metric }: { label: string; metric: AnalyticsMetric | undefined }) {
  if (!metric?.period || !metric.compared) return null;
  return (
    <p>
      {label}: {periodLabel(metric.period)}, before {periodLabel(metric.compared)}.
    </p>
  );
}

/** Growth against the chosen earlier period, and the locations side by side. */
export function CompareSection({ range, location, locations, hasGoogle, googleFiguresOn }: SectionProps) {
  const google = useGooglePerformance(range, location, hasGoogle && googleFiguresOn);
  const reviews = useReviewsSection(range, location, hasGoogle);
  const posts = usePostsSection(range, location, hasGoogle);
  const qr = useQrSummary(range, location);
  const several = locations.length > 1;
  const comparison = useLocationComparison(range, several);

  return (
    <div className="space-y-4">
      <Card aria-label="Now and before">
        <CardHeader title="Now and before" detail="Each figure against the period chosen above" />
        <div aria-hidden="true" className={cn("mt-4 hidden gap-x-4 border-b border-border pb-2 text-[12px] font-medium text-muted-foreground sm:grid", COLUMNS)}>
          <span>Figure</span>
          <span className="text-right">Now</span>
          <span className="text-right">Before</span>
          <span className="text-right">Change</span>
        </div>
        <div className="divide-y divide-border max-sm:mt-2">
          {hasGoogle && (
            <>
              {googleFiguresOn && (
              <GrowthGroup query={google} label="Google figures">
                {({ metrics }) => (
                  <>
                    <GrowthRow label="Profile impressions" metric={metrics.impressions} />
                    <GrowthRow label="Calls" metric={metrics.call_clicks} />
                    <GrowthRow label="Directions" metric={metrics.direction_requests} />
                    <GrowthRow label="Website clicks" metric={metrics.website_clicks} />
                  </>
                )}
              </GrowthGroup>
              )}
              <GrowthGroup query={reviews} label="Reviews">
                {({ metrics }) => (
                  <>
                    <GrowthRow label="New reviews" metric={metrics.new_reviews} />
                    <GrowthRow label="Rating of new reviews" metric={metrics.average_rating_new} />
                    <GrowthRow label="Reviews replied to" metric={metrics.response_rate} />
                  </>
                )}
              </GrowthGroup>
              <GrowthGroup query={posts} label="Posts">
                {({ metrics }) => <GrowthRow label="Posts published" metric={metrics.posts_published} />}
              </GrowthGroup>
            </>
          )}
          <GrowthGroup query={qr} label="QR campaigns">
            {({ metrics }) => (
              <>
                <GrowthRow label="Review page opens" metric={metrics.opens} />
                <GrowthRow label="Continued to Google" metric={metrics.continued_to_google} />
              </>
            )}
          </GrowthGroup>
        </div>
        <div className="mt-3 space-y-0.5 text-[12px] text-muted-foreground">
          <Dates label="Impressions, calls, directions and website clicks" metric={google.data?.metrics.impressions} />
          <Dates label={googleFiguresOn ? "Everything else" : "Dates"} metric={qr.data?.metrics.opens} />
        </div>
      </Card>
      {several && (
        <QuerySection query={comparison} label="The location comparison" skeleton={<SectionSkeleton cards={0} />}>
          {(data) => <LocationCard data={data} googleFiguresOn={googleFiguresOn} />}
        </QuerySection>
      )}
    </div>
  );
}
