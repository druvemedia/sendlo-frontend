"use client";

import Link from "next/link";
import { useState } from "react";
import { useAnalyticsInsights, useGooglePerformance, usePostsSection, useQrSummary, useReviewsSection } from "@/hooks/analytics/useBusinessAnalytics";
import { cn } from "@/lib/utils";
import { InsightList } from "./insights";
import { MetricCard, MetricNotes, MetricParts, QuerySection } from "./parts";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendCard } from "./trend-card";
import type { SectionProps } from "./section-types";

const TRENDS = [
  { key: "impressions", label: "Profile impressions" },
  { key: "customer_actions", label: "Customer actions" },
] as const;

const SMALL = <Skeleton className="h-[116px] rounded-2xl" />;

/** What an owner wants to know first: were we seen, did people act, and what is behind it. */
export function OverviewSection({ range, location, hasGoogle, googleFiguresOn, buildHref }: SectionProps) {
  const figures = hasGoogle && googleFiguresOn;
  const google = useGooglePerformance(range, location, figures);
  const reviews = useReviewsSection(range, location, hasGoogle);
  const posts = usePostsSection(range, location, hasGoogle);
  const qr = useQrSummary(range, location);
  const insights = useAnalyticsInsights(range, location, hasGoogle);
  const [trend, setTrend] = useState<(typeof TRENDS)[number]["key"]>("impressions");

  return (
    <div className="space-y-5">
      {figures && (
        <QuerySection
          query={google}
          label="Google figures"
          skeleton={
            <div className="grid gap-3 md:grid-cols-2">
              <Skeleton className="h-[230px] rounded-2xl" />
              <Skeleton className="h-[230px] rounded-2xl" />
            </div>
          }
        >
          {({ metrics }) => (
            <>
            <div className="grid gap-3 md:grid-cols-2">
              <MetricCard notesBelow size="large" label="Profile impressions" metric={metrics.impressions}>
                <MetricParts
                  parts={[
                    { label: "Google Search", metric: metrics.impressions_search },
                    { label: "Google Maps", metric: metrics.impressions_maps },
                    { label: "On mobile", metric: metrics.impressions_mobile },
                  ]}
                />
              </MetricCard>
              <MetricCard notesBelow size="large" label="Customer actions" metric={metrics.customer_actions}>
                <MetricParts
                  parts={[
                    { label: "Calls", metric: metrics.call_clicks },
                    { label: "Directions", metric: metrics.direction_requests },
                    { label: "Website", metric: metrics.website_clicks },
                  ]}
                />
              </MetricCard>
            </div>
            <MetricNotes items={TRENDS.map((t) => ({ label: t.label, metric: metrics[t.key] }))} />
            </>
          )}
        </QuerySection>
      )}

      <div className={cn("grid grid-cols-2 gap-3", hasGoogle ? "lg:grid-cols-4" : "sm:max-w-md")}>
        {hasGoogle && (
          <>
            <QuerySection query={reviews} label="Reviews" skeleton={SMALL}>
              {({ metrics }) => <MetricCard label="New reviews" metric={metrics.new_reviews} />}
            </QuerySection>
            <QuerySection query={reviews} label="Response rate" skeleton={SMALL}>
              {({ metrics }) => <MetricCard label="Reviews replied to" metric={metrics.response_rate} />}
            </QuerySection>
            <QuerySection query={posts} label="Posts" skeleton={SMALL}>
              {({ metrics }) => <MetricCard label="Posts published" metric={metrics.posts_published} />}
            </QuerySection>
          </>
        )}
        <QuerySection query={qr} label="QR campaigns" skeleton={SMALL}>
          {({ metrics }) =>
            location && metrics.opens.state === "not_connected" ? (
              <section aria-label="Review page opens" className="flex h-full flex-col rounded-2xl border border-dashed border-border bg-card p-4">
                <h3 className="text-[12.5px] font-medium text-muted-foreground">Review page opens</h3>
                <p className="mt-2 text-[12.5px] leading-snug">No QR campaign is linked to this location.</p>
                <Link href={buildHref({ section: "qr" })} className="mt-1 text-[12.5px] font-medium text-accent-foreground underline underline-offset-4">
                  Link one
                </Link>
              </section>
            ) : (
              <MetricCard label="Review page opens" metric={metrics.opens} />
            )
          }
        </QuerySection>
      </div>

      {hasGoogle && (
        <>
          {insights.data && <InsightList insights={insights.data.insights} buildHref={buildHref} />}
          {figures && (
          <QuerySection query={google} label="The daily trend" skeleton={<Skeleton className="h-[380px] rounded-2xl" />}>
            {({ metrics }) => (
              <TrendCard
                title={TRENDS.find((t) => t.key === trend)!.label}
                metric={metrics[trend]}
                action={
                  <div role="group" aria-label="Show" className="flex rounded-lg bg-secondary p-0.5">
                    {TRENDS.map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        aria-pressed={trend === t.key}
                        onClick={() => setTrend(t.key)}
                        className={cn(
                          "min-h-8 rounded-md px-2.5 text-[12px] font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                          trend === t.key ? "bg-card shadow-sm" : "text-foreground/70",
                        )}
                      >
                        {t.key === "impressions" ? "Impressions" : "Actions"}
                      </button>
                    ))}
                  </div>
                }
              />
            )}
          </QuerySection>
          )}
        </>
      )}
    </div>
  );
}
