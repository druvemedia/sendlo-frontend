"use client";

import { useAnalyticsEngagement } from "@/hooks/analytics/useAnalyticsEngagement";
import { PanelShell } from "./panel-shell";
import { KpiTile } from "./kpi-tile";
import { TrendChart } from "./trend-chart";
import { Period } from "@/types/analytics";

interface AnalyticsEngagementPanelProps {
  period: Period;
  dateFrom: string;
  dateTo: string;
}

export function AnalyticsEngagementPanel({ period, dateFrom, dateTo }: AnalyticsEngagementPanelProps) {
  const query = useAnalyticsEngagement(period, dateFrom || undefined, dateTo || undefined);

  return (
    <PanelShell {...query}>
      {(data) => (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <KpiTile label="Automation executions" block={data.automation_executions} />
            <KpiTile label="Workflow completions" block={data.workflow_completions} />
            <KpiTile label="Workflow failures" block={data.workflow_failures} />
          </div>

          <div className="rounded-xl border border-border bg-card p-4">
            <p className="mb-2 text-[12.5px] font-semibold">Automation executions — daily trend</p>
            <TrendChart data={data.trend} gradientId="engagementTrend" />
          </div>
        </div>
      )}
    </PanelShell>
  );
}
