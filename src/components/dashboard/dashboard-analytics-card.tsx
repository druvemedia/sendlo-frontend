"use client";

import Link from "next/link";
import { ArrowRight, Loader2 } from "lucide-react";
import { useAnalyticsOverview } from "@/hooks/analytics/useAnalyticsOverview";
import { useAnalyticsMessaging } from "@/hooks/analytics/useAnalyticsMessaging";
import { KpiTile, SimpleStatTile } from "@/components/analytics/kpi-tile";
import { TrendChart } from "@/components/analytics/trend-chart";

/** A basic at-a-glance summary — the full breakdown (tabs, trends, period picker) lives at /analytics. */
export function DashboardAnalyticsCard() {
  const overview = useAnalyticsOverview("last_7_days");
  const messaging = useAnalyticsMessaging("last_7_days");

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight">Performance</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Last 7 days</p>
        </div>
        <Link
          href="/analytics"
          className="flex items-center gap-1 text-[12.5px] font-medium text-primary hover:underline"
        >
          View full analytics
          <ArrowRight className="size-3.5" />
        </Link>
      </div>

      {overview.isLoading || !overview.data ? (
        <Loader2 className="mt-5 size-5 animate-spin text-muted-foreground" />
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <KpiTile label="Messages sent" block={overview.data.messages_sent} />
          <KpiTile label="Automation executions" block={overview.data.automation_executions} />
          <SimpleStatTile
            label="Completion rate"
            value={overview.data.workflow_completion_rate_pct}
            format={(v) => `${v}%`}
          />
          <KpiTile label="Followers" block={overview.data.followers_count} />
        </div>
      )}

      <div className="mt-4 rounded-xl border border-border p-4">
        <div className="mb-1 flex items-baseline justify-between">
          <p className="text-[13px] font-semibold">Messages sent</p>
          <p className="text-[11px] text-muted-foreground">Updated hourly</p>
        </div>
        {messaging.isLoading || !messaging.data ? (
          <Loader2 className="mt-3 size-5 animate-spin text-muted-foreground" />
        ) : (
          <TrendChart data={messaging.data.trend} gradientId="dashboardMessagingTrend" height={120} />
        )}
      </div>
    </section>
  );
}
