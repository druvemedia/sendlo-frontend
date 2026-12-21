"use client";

import { ButtonLink } from "@/components/reviews/button-link";
import { useGmbAutomationSection, useInstagramSummary } from "@/hooks/analytics/useBusinessAnalytics";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { shortDate } from "@/lib/businessAnalytics";
import type { AnalyticsRange, InstagramAutomationSummary } from "@/types/businessAnalytics";
import { Card, CardHeader, EmptyState, MetricCard, Notice, QuerySection } from "./parts";
import type { SectionProps } from "./section-types";
import { TrendCard } from "./trend-card";

const UTC_NOTE = "Instagram days follow UTC (they start at 5:30 am in India) and are counted once they are over.";

/** Relevant while Instagram is connected, and also afterwards if there are figures from when it was. */
function useInstagram(range: AnalyticsRange) {
  const accounts = useInstagramAccounts();
  const summary = useInstagramSummary(range);
  const connected = accounts.data?.some((a) => a.connected);
  return { summary, connected, relevant: connected !== false || !!summary.data?.recorded_since };
}

/** A quiet period should read as "nothing since ...", not only as a row of zeros. */
function QuietNotice({ data }: { data: InstagramAutomationSummary }) {
  const runs = data.metrics.automations_run;
  if (!data.last_activity_on || runs.current !== 0 || !runs.period || data.last_activity_on >= runs.period.from) return null;
  return (
    <Notice
      title={`No automation has run since ${shortDate(data.last_activity_on)}`}
      action={<ButtonLink href="/instagram">Check Instagram</ButtonLink>}
    >
      Nothing started any of your automations in these dates.
    </Notice>
  );
}

export function EngagementSection({ range }: SectionProps) {
  const { summary, connected, relevant } = useInstagram(range);
  if (!relevant)
    return (
      <EmptyState title="No messaging channel connected" href="/instagram" cta="Connect Instagram">
        Connect Instagram to see how many messages your automations send and how your audience grows.
      </EmptyState>
    );
  return (
    <QuerySection query={summary} label="Instagram">
      {(data) => (
        <div className="space-y-4">
          {connected === false && (
            <Notice tone="attention" title="Instagram is disconnected" action={<ButtonLink href="/instagram">Reconnect</ButtonLink>}>
              These are the figures from before.
            </Notice>
          )}
          <QuietNotice data={data} />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <MetricCard label="Messages sent" metric={data.metrics.messages_sent} />
            <MetricCard label="Followers" metric={data.metrics.followers} />
            <div className="col-span-2 lg:col-span-1">
              <MetricCard label="Automations started by customers" metric={data.metrics.automations_run} />
            </div>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <TrendCard title="Messages sent" metric={data.metrics.messages_sent} />
            <TrendCard title="Followers" metric={data.metrics.followers} />
          </div>
          <p className="text-[12px] text-muted-foreground">{UTC_NOTE} They belong to your account, not to one Google location.</p>
        </div>
      )}
    </QuerySection>
  );
}

const REPLY_MODES: Record<string, string> = {
  AUTO_4_5: "Automatic for 4 and 5 stars",
  APPROVAL_REQUIRED: "You approve each reply",
  DISABLED: "Off",
};
const POST_MODES: Record<string, string> = {
  AUTO_SERIES: "Automatic for series",
  APPROVAL_REQUIRED: "You approve each post",
};

export function AutomationSection({ range, location, hasGoogle }: SectionProps) {
  const google = useGmbAutomationSection(range, location, hasGoogle);
  const { summary, relevant } = useInstagram(range);
  if (!hasGoogle && !relevant)
    return (
      <EmptyState title="No automation yet" href="/gmb" cta="Connect Google">
        Connect Google or Instagram, and see here what Sendlo does for you.
      </EmptyState>
    );
  return (
    <div className="space-y-8">
      {hasGoogle && (
        <section aria-label="Google reviews and posts" className="space-y-3">
          <h2 className="text-[15px] font-semibold tracking-tight">Google reviews and posts</h2>
          <QuerySection query={google} label="Google automation">
            {({ metrics, active_post_series, locations }) => (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <MetricCard label="Automatic replies" metric={metrics.auto_replies_published} />
                  <MetricCard label="Replies you approved" metric={metrics.approved_replies_published} />
                  <MetricCard label="Automatic posts" metric={metrics.auto_posts_published} />
                  <MetricCard label="Replies that failed" metric={metrics.auto_replies_failed} lowerIsBetter />
                </div>
                <Card aria-label="Settings per location">
                  <CardHeader title="Settings per location" detail={`${active_post_series} active post series`} source="sendlo" />
                  <ul className="mt-3 divide-y divide-border">
                    {locations.map((l) => (
                      <li key={l.location_id} className="grid gap-x-4 gap-y-0.5 py-2.5 text-[13px] sm:grid-cols-3">
                        <span className="truncate font-medium">{l.name ?? "Unnamed location"}</span>
                        <span className="text-muted-foreground">Replies: {REPLY_MODES[l.reply_mode ?? "DISABLED"] ?? l.reply_mode}</span>
                        <span className="text-muted-foreground">Posts: {POST_MODES[l.post_mode ?? "APPROVAL_REQUIRED"] ?? l.post_mode}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              </div>
            )}
          </QuerySection>
        </section>
      )}
      {relevant && (
        <section aria-label="Instagram automations" className="space-y-3">
          <h2 className="text-[15px] font-semibold tracking-tight">Instagram automations</h2>
          <QuerySection query={summary} label="Instagram automation">
            {(data) => (
              <div className="space-y-4">
                <QuietNotice data={data} />
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <MetricCard label="Automations run" metric={data.metrics.automations_run} />
                  <MetricCard label="Completed" metric={data.metrics.workflows_completed} />
                  <MetricCard label="Failed" metric={data.metrics.workflows_failed} lowerIsBetter />
                  <MetricCard label="Completion rate" metric={data.metrics.completion_rate} />
                </div>
                <TrendCard title="Automations run" metric={data.metrics.automations_run} />
                <p className="text-[12px] text-muted-foreground">{UTC_NOTE}</p>
              </div>
            )}
          </QuerySection>
        </section>
      )}
    </div>
  );
}
