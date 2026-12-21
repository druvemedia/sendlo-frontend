"use client";

import { format, parseISO } from "date-fns";
import { useState } from "react";
import { useGoogleKeywords, useGooglePerformance } from "@/hooks/analytics/useBusinessAnalytics";
import { formatMetric, stateCopy } from "@/lib/businessAnalytics";
import type { AnalyticsMetric, GooglePerformance } from "@/types/businessAnalytics";
import { SplitBar } from "./bars";
import { Card, CardHeader, MetricCard, MetricNotes, QuerySection, SectionSkeleton } from "./parts";
import type { SectionProps } from "./section-types";
import { TrendCard } from "./trend-card";

const hasValues = (...metrics: AnalyticsMetric[]) => metrics.every((m) => m.current !== null);

const OPTIONAL = [
  { key: "bookings", label: "Bookings" },
  { key: "menu_clicks", label: "Menu clicks" },
  { key: "message_clicks", label: "Message clicks" },
] as const;

const CARDS = [
  { key: "impressions", label: "Impressions" },
  { key: "customer_actions", label: "Customer actions" },
  { key: "call_clicks", label: "Calls" },
  { key: "direction_requests", label: "Directions" },
  { key: "website_clicks", label: "Website clicks" },
] as const;

function Discovery({ metrics }: Pick<GooglePerformance, "metrics">) {
  const optional = OPTIONAL.filter((o) => metrics[o.key].current !== null);
  const missing = OPTIONAL.filter((o) => metrics[o.key].state === "not_reported");
  return (
    <Card aria-label="How customers find you">
      <CardHeader title="How customers find you" source="google" />
      <div className="mt-4 space-y-5">
        {hasValues(metrics.impressions_search, metrics.impressions_maps) ? (
          <SplitBar
            label="Where your profile was shown"
            parts={[
              { label: "Google Search", value: metrics.impressions_search.current! },
              { label: "Google Maps", value: metrics.impressions_maps.current! },
            ]}
          />
        ) : null}
        {hasValues(metrics.impressions_mobile, metrics.impressions_desktop) ? (
          <SplitBar
            label="On which device"
            parts={[
              { label: "Mobile", value: metrics.impressions_mobile.current! },
              { label: "Desktop", value: metrics.impressions_desktop.current! },
            ]}
          />
        ) : null}
        {!hasValues(metrics.impressions_search) && !hasValues(metrics.impressions_mobile) && (
          <p className="text-[13px] text-muted-foreground">{stateCopy(metrics.impressions.state, "google").detail}</p>
        )}
        {optional.length > 0 && (
          <dl className="grid grid-cols-3 gap-2 border-t border-border pt-4">
            {optional.map(({ key, label }) => (
              <div key={key}>
                <dt className="text-[12px] text-muted-foreground">{label}</dt>
                <dd className="text-[16px] font-semibold">{formatMetric(metrics[key].current, "count")}</dd>
              </div>
            ))}
          </dl>
        )}
        {missing.length > 0 && (
          <p className="border-t border-border pt-3 text-[12px] text-muted-foreground">
            Google doesn&rsquo;t report {missing.map((m) => m.label.toLowerCase()).join(", ").replace(/, ([^,]*)$/, " or $1")} for your
            business.
          </p>
        )}
      </div>
    </Card>
  );
}

function Keywords({ location }: { location: string | undefined }) {
  const [month, setMonth] = useState<string | undefined>();
  const query = useGoogleKeywords(location, month);
  return (
    <QuerySection query={query} label="Search terms" skeleton={<SectionSkeleton cards={0} />}>
      {(data) => (
        <Card aria-label="Search terms">
          <CardHeader
            title="What people searched for"
            detail="How often your profile was shown for each search. Google reports this once a month."
            source="google"
            action={
              data.available_months.length > 1 ? (
                <select
                  aria-label="Month"
                  value={data.month?.slice(0, 7) ?? ""}
                  onChange={(e) => setMonth(e.target.value)}
                  className="h-8 rounded-lg border border-input bg-card px-2 text-[12.5px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
                >
                  {data.available_months.map((m) => (
                    <option key={m} value={m.slice(0, 7)}>
                      {format(parseISO(m), "MMMM yyyy")}
                    </option>
                  ))}
                </select>
              ) : undefined
            }
          />
          {data.keywords.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-muted-foreground">
              {data.state === "not_reported" || data.state === "ok"
                ? "Google has no search terms for this month."
                : stateCopy(data.state, "google").detail}
            </p>
          ) : (
            <table className="mt-3 w-full text-left text-[13px]">
              <thead>
                <tr className="text-[12px] text-muted-foreground">
                  <th scope="col" className="pb-2 font-medium">Search</th>
                  <th scope="col" className="pb-2 text-right font-medium">Shown</th>
                  <th scope="col" className="pb-2 pl-3 text-right font-medium">Month before</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {data.keywords.map((k) => (
                  <tr key={k.keyword} className="border-t border-border">
                    <th scope="row" className="max-w-0 truncate py-2 pr-3 font-normal" style={{ width: "60%" }}>{k.keyword}</th>
                    <td className="py-2 text-right font-semibold whitespace-nowrap">
                      {k.fewer_than !== null ? `under ${k.fewer_than}` : formatMetric(k.impressions, "count")}
                    </td>
                    <td className="py-2 pl-3 text-right text-muted-foreground">{formatMetric(k.previous, "count")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {data.locations_included > 0 && data.locations_included < data.locations_total && (
            <p className="mt-3 text-[12px] text-muted-foreground">
              From {data.locations_included} of {data.locations_total} locations.
            </p>
          )}
        </Card>
      )}
    </QuerySection>
  );
}

export function GoogleSection({ range, location }: SectionProps) {
  const query = useGooglePerformance(range, location);
  return (
    <div className="space-y-4">
      <QuerySection query={query} label="Google figures">
        {({ metrics, notes }) => (
          <div className="space-y-4">
            <div>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-5 [&>*:first-child]:max-lg:col-span-2">
                {CARDS.map(({ key, label }) => (
                  <MetricCard key={key} notesBelow label={label} metric={metrics[key]} />
                ))}
              </div>
              <MetricNotes items={CARDS.map(({ key, label }) => ({ label, metric: metrics[key] }))} />
            </div>
            <TrendCard title="Profile impressions" metric={metrics.impressions} />
            <div className="grid gap-4 lg:grid-cols-2">
              <TrendCard title="Customer actions" metric={metrics.customer_actions} />
              <Discovery metrics={metrics} />
            </div>
            {notes.map((note) => (
              <p key={note} className="text-[12px] text-muted-foreground">{note}</p>
            ))}
          </div>
        )}
      </QuerySection>
      <Keywords location={location} />
    </div>
  );
}
