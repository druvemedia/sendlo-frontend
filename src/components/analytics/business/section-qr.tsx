"use client";

import { useQrSummary } from "@/hooks/analytics/useBusinessAnalytics";
import { formatMetric } from "@/lib/businessAnalytics";
import type { AnalyticsLocation, QrCampaignRow, QrSummary } from "@/types/businessAnalytics";
import { BarList, SplitBar } from "./bars";
import { LocationLinks } from "./location-links";
import { Card, CardHeader, EmptyState, MetricCard, QuerySection } from "./parts";
import type { SectionProps } from "./section-types";
import { TrendCard } from "./trend-card";

const STEPS = [
  { key: "opens", label: "Opened the review page" },
  { key: "ratings_given", label: "Gave a rating" },
  { key: "reviews_generated", label: "Got a review text" },
  { key: "continued_to_google", label: "Continued to Google" },
] as const;

function CampaignTable({ rows, label }: { rows: QrCampaignRow[]; label: string }) {
  return (
    <div tabIndex={0} role="region" aria-label={label} className="mt-2 overflow-x-auto outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
      <table className="w-full min-w-[420px] table-fixed text-left text-[13px]">
        <thead>
          <tr className="text-[12px] text-muted-foreground">
            <th scope="col" className="pb-2 font-medium">Campaign</th>
            <th scope="col" className="pb-2 w-20 pl-3 text-right font-medium">Opens</th>
            <th scope="col" className="pb-2 w-20 pl-3 text-right font-medium">Before</th>
            <th scope="col" className="pb-2 w-32 pl-3 text-right font-medium">Went to Google</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((c) => (
            <tr key={c.campaign_id} className="border-t border-border">
              <th scope="row" className="py-2.5 pr-3 font-normal">
                <span className="font-medium">{c.name}</span>
                {!c.is_active && <span className="ml-2 text-[12px] text-muted-foreground">Paused</span>}
                <span className="block text-[12px] text-muted-foreground">{c.location_name}</span>
              </th>
              <td className="py-2.5 pl-3 text-right font-semibold">{formatMetric(c.opens, "count")}</td>
              <td className="py-2.5 pl-3 text-right text-muted-foreground">{formatMetric(c.previous_opens, "count")}</td>
              <td className="py-2.5 pl-3 text-right">
                {formatMetric(c.continued_to_google, "count")}
                {c.continue_rate !== null && <span className="text-muted-foreground"> ({formatMetric(c.continue_rate, "percent")})</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Campaigns({ data, google }: { data: QrSummary; google: AnalyticsLocation[] }) {
  const groups = google.length
    ? [
        ...google.map((g) => ({ name: g.name ?? "Unnamed location", rows: data.campaigns.filter((c) => c.gmb_location_id === g.id) })),
        { name: "Not linked to a Google location", rows: data.campaigns.filter((c) => !google.some((g) => g.id === c.gmb_location_id)) },
      ].filter((g) => g.rows.length > 0)
    : [{ name: "", rows: data.campaigns }];
  return (
    <Card aria-label="Campaigns">
      <CardHeader
        title="Campaigns"
        detail={data.top_campaign ? `${data.top_campaign.name} was opened most, ${data.top_campaign.opens} times.` : undefined}
        source="sendlo"
      />
      <div className="mt-4 space-y-6">
        {groups.map((g, i) => (
          <div key={i}>
            {g.name && <h4 className="text-[12.5px] font-semibold">{g.name}</h4>}
            <CampaignTable rows={g.rows} label={g.name || "All campaigns"} />
          </div>
        ))}
      </div>
    </Card>
  );
}

function Results({ data, google }: { data: QrSummary; google: AnalyticsLocation[] }) {
  const { metrics, sources } = data;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard label="Review page opens" metric={metrics.opens} />
        <MetricCard label="Ratings given" metric={metrics.ratings_given} />
        <MetricCard label="Continued to Google" metric={metrics.continued_to_google} />
        <MetricCard label="Share that continued" metric={metrics.continue_rate} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card aria-label="From opening to Google">
          <CardHeader title="From opening to Google" source="sendlo" />
          <div className="mt-4">
            <BarList label="Steps" bars={STEPS.map((s) => ({ key: s.key, label: s.label, value: metrics[s.key].current }))} />
          </div>
          <p className="mt-4 text-[12px] text-muted-foreground">Whether a customer then posted the review can&rsquo;t be seen by Sendlo.</p>
        </Card>
        {sources && (
          <Card aria-label="How the page was opened">
            <CardHeader title="How the page was opened" source="sendlo" />
            <div className="mt-4">
              <SplitBar
                label="Opens"
                parts={[
                  { label: "QR code", value: sources.qr },
                  { label: "Link", value: sources.link },
                  { label: "Not recorded", value: sources.not_recorded },
                ]}
              />
            </div>
            {sources.not_recorded > 0 && (
              <p className="mt-4 text-[12px] text-muted-foreground">
                QR codes made earlier keep working, but their scans can&rsquo;t be told apart from links. Download a code again to have its scans
                counted.
              </p>
            )}
          </Card>
        )}
      </div>
      <TrendCard title="Review page opens" metric={metrics.opens} />
      <Campaigns data={data} google={google} />
    </div>
  );
}

export function QrSection({ range, location, locations }: SectionProps) {
  const query = useQrSummary(range, location);
  // Linking is offered for every place, also while one Google location is chosen above.
  const all = useQrSummary(range);
  return (
    <div className="space-y-4">
      <QuerySection query={query} label="QR campaigns">
        {(data) =>
          data.sources ? (
            <Results data={data} google={locations} />
          ) : location ? (
            <EmptyState title="No QR campaign is linked to this location">
              {all.data?.campaigns.length ? "Link one below to see its results here." : "Create a QR campaign first; its results show up here."}
            </EmptyState>
          ) : (
            <EmptyState title="No QR campaign yet" href="/reviews" cta="Create a QR campaign">
              Put a QR code on your counter or bill. You will see here how often it is opened and how many customers go on to Google.
            </EmptyState>
          )
        }
      </QuerySection>
      {all.data && <LocationLinks campaigns={all.data.campaigns} google={locations} />}
    </div>
  );
}
