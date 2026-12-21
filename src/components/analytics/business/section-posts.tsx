"use client";

import { format, parseISO } from "date-fns";
import { ButtonLink } from "@/components/reviews/button-link";
import { usePostsSection } from "@/hooks/analytics/useBusinessAnalytics";
import { Card, MetricCard, MetricHeading, QuerySection } from "./parts";
import type { SectionProps } from "./section-types";
import { TrendCard } from "./trend-card";

const when = (iso: string) => format(parseISO(iso), "d MMM yyyy, h:mm a");

export function PostsSection({ range, location }: SectionProps) {
  const query = usePostsSection(range, location);
  return (
    <QuerySection query={query} label="Posts">
      {({ metrics, scheduled, last_published_at }) => (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricCard label="Posts published" metric={metrics.posts_published} />
            <MetricCard label="Not published" metric={metrics.posts_failed} lowerIsBetter />
            <MetricCard label="Publishing success" metric={metrics.publish_success_rate} />
            <Card aria-label="Scheduled" className="p-4 sm:p-4">
              <MetricHeading label="Scheduled" source="sendlo" />
              <p className="mt-1.5 text-[24px] font-semibold leading-tight tracking-tight">{scheduled.count}</p>
              <p className="mt-1.5 text-[12px] text-muted-foreground">
                {scheduled.next_at ? `Next: ${when(scheduled.next_at)}` : "No post is planned."}
              </p>
            </Card>
          </div>
          <TrendCard title="Posts published" metric={metrics.posts_published} />
          <Card aria-label="About post figures" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[13px] text-muted-foreground">
              {last_published_at ? `Last post: ${when(last_published_at)}. ` : "No post has been published through Sendlo yet. "}
              Google no longer reports views or clicks for single posts, so they aren&rsquo;t shown here.
            </p>
            <ButtonLink href={location ? `/gmb?section=posts&location=${location}` : "/gmb?section=posts"}>Open posts</ButtonLink>
          </Card>
        </div>
      )}
    </QuerySection>
  );
}
