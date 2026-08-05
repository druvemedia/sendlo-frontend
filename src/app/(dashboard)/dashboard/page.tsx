"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
// import { StatsGrid } from "@/features/dashboard/components/stats-grid";
// import { PerformanceChart } from "@/features/dashboard/components/performance-chart";
// import { RecentActivity } from "@/features/dashboard/components/recent-activity";
import { TopAutomationCard } from "@/features/dashboard/components/top-automation-card";
import { AutomationsTable } from "@/features/automation/components/automations-table";
import { QueryErrorState } from "@/components/shared/query-error-state";
import { useAutomations } from "@/hooks/automation/useAutomations";
import { isCapabilityError } from "@/lib/error-messages";

// StatsGrid, PerformanceChart, and RecentActivity are commented out below —
// all three are backed by dashboard.service.ts's mock branch, and there is no
// analytics/reporting/activity-log endpoint anywhere in the real backend (see
// frontend handbook §18-not-implemented.md §18.3, §18.9). Uncomment once a
// real dashboard-stats/timeseries/activity endpoint exists.
export default function DashboardPage() {
  // "Recent automations" and "Latest automation" below both call
  // useAutomations() themselves (React Query dedupes the fetch, same key) —
  // but each used to render its own capability-gate empty state on error,
  // showing "connect your Instagram account" twice side by side. Checked once
  // here instead, so onboarding shows a single prompt.
  const { error, refetch } = useAutomations();
  const needsOnboarding = isCapabilityError(error);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Dashboard"
        description="Here's what's happening across your Instagram automations."
        actions={
          <Button render={<Link href="/dashboard/automations/new" />}>
            <Plus className="size-4" />
            Create automation
          </Button>
        }
      />

      {/* <StatsGrid /> */}

      {/*
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <PerformanceChart />
        </div>
        <div className="flex flex-col gap-6">
          <TopAutomationCard />
        </div>
      </div>
      */}

      {needsOnboarding ? (
        // No extra Card wrapper here — QueryErrorState already renders its own
        // dashed-border EmptyState frame (same as Instagram Accounts, Templates,
        // and the Automations table's own empty state). Wrapping it in a second,
        // solid-border Card produced a double-framed box for what is a normal
        // first-run state, not an error.
        <QueryErrorState error={error} onRetry={() => refetch()} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Recent automations</CardTitle>
              <Button variant="ghost" size="sm" render={<Link href="/dashboard/automations" />}>
                View all
              </Button>
            </CardHeader>
            <CardContent>
              <AutomationsTable limit={5} />
            </CardContent>
          </Card>
          <TopAutomationCard />
          {/* <RecentActivity /> */}
        </div>
      )}
    </div>
  );
}
