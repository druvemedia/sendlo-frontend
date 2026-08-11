"use client";

import Link from "next/link";
import { ArrowRight, Loader2 } from "lucide-react";
import { useAnalyticsOverview } from "@/hooks/analytics/useAnalyticsOverview";
import { KpiTile } from "@/components/analytics/kpi-tile";

/** A basic at-a-glance summary — the full breakdown (tabs, trends, period picker) lives at /analytics. */
export function DashboardAnalyticsCard() {
  const { data, isLoading } = useAnalyticsOverview("last_7_days");

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight">Analytics</h2>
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

      {isLoading || !data ? (
        <Loader2 className="mt-5 size-5 animate-spin text-muted-foreground" />
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <KpiTile label="Messages sent" block={data.messages_sent} />
          <KpiTile label="Automation executions" block={data.automation_executions} />
          <KpiTile label="Workflow completions" block={data.workflow_completions} />
          <KpiTile label="Followers" block={data.followers_count} />
        </div>
      )}
    </section>
  );
}
