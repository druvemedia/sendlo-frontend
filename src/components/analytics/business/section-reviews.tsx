"use client";

import { ButtonLink } from "@/components/reviews/button-link";
import { useReviewsSection } from "@/hooks/analytics/useBusinessAnalytics";
import { formatMetric, stateCopy } from "@/lib/businessAnalytics";
import { BarList } from "./bars";
import { Card, CardHeader, MetricCard, MetricNotes, QuerySection } from "./parts";
import type { SectionProps } from "./section-types";
import { TrendCard } from "./trend-card";

export function ReviewsSection({ range, location, locations }: SectionProps) {
  const query = useReviewsSection(range, location);
  const accountOf = (id: string) => locations.find((l) => l.id === id)?.account_id;
  return (
    <QuerySection query={query} label="Reviews">
      {({ metrics, totals, distribution, unanswered }) => {
        const waiting = unanswered.by_location.filter((l) => l.count > 0);
        return (
          <div className="space-y-4">
            <div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <MetricCard notesBelow label="New reviews" metric={metrics.new_reviews} />
              <MetricCard notesBelow label="Rating of new reviews" metric={metrics.average_rating_new} />
              <MetricCard notesBelow label="Replied to" metric={metrics.response_rate} />
              <MetricCard notesBelow label="Usual time to reply" metric={metrics.median_response_minutes} lowerIsBetter hint="Middle value, approximate" />
            </div>
            <MetricNotes
              items={[
                { label: "New reviews", metric: metrics.new_reviews },
                { label: "Rating of new reviews", metric: metrics.average_rating_new },
                { label: "Replied to", metric: metrics.response_rate },
                { label: "Usual time to reply", metric: metrics.median_response_minutes },
              ]}
            />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <Card aria-label="All reviews">
                <CardHeader title="All reviews" detail="Since the profile exists" source="google" />
                {totals.total_reviews !== null ? (
                  <p className="mt-3 flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[34px] font-semibold leading-none tracking-tight">{formatMetric(totals.average_rating, "rating")}</span>
                    <span className="text-[13px] text-muted-foreground">
                      out of 5, from {formatMetric(totals.total_reviews, "count")} reviews
                    </span>
                  </p>
                ) : (
                  <p className="mt-3 text-[13px] text-muted-foreground">
                    {totals.state === "ok" ? "Google hasn't sent the total yet." : stateCopy(totals.state, "google").detail}
                  </p>
                )}
                {distribution.based_on > 0 && (
                  <div className="mt-5">
                    <BarList
                      label="Reviews by rating"
                      bars={[5, 4, 3, 2, 1].map((star) => ({
                        key: String(star),
                        label: `${star} ${star === 1 ? "star" : "stars"}`,
                        value: distribution.ratings[String(star)] ?? 0,
                      }))}
                    />
                    {!distribution.complete && (
                      <p className="mt-3 text-[12px] text-muted-foreground">
                        By rating: the {formatMetric(distribution.based_on, "count")} reviews Sendlo has read, not all of them.
                      </p>
                    )}
                  </div>
                )}
              </Card>
              <Card aria-label="Waiting for a reply">
                <CardHeader title="Waiting for a reply" detail="All reviews without a reply, whatever the dates above" source="google" />
                {unanswered.count === null ? (
                  <p className="mt-3 text-[13px] text-muted-foreground">{stateCopy(totals.state, "google").detail}</p>
                ) : waiting.length === 0 ? (
                  <p className="mt-3 text-[13px] text-muted-foreground">Every review has a reply.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-border">
                    {waiting.map((l) => (
                      <li key={l.location_id} className="flex items-center justify-between gap-3 py-2.5">
                        <span className="min-w-0">
                          <span className="block truncate text-[13.5px] font-medium">{l.name ?? "Unnamed location"}</span>
                          <span className="text-[12.5px] text-muted-foreground">
                            {l.count} {l.count === 1 ? "review" : "reviews"}
                          </span>
                        </span>
                        <ButtonLink href={`/gmb?${new URLSearchParams({ ...(accountOf(l.location_id) ? { account: accountOf(l.location_id)! } : {}), section: "reviews", location: l.location_id })}`}>
                          Reply
                        </ButtonLink>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
            <TrendCard title="New reviews" metric={metrics.new_reviews} />
          </div>
        );
      }}
    </QuerySection>
  );
}
