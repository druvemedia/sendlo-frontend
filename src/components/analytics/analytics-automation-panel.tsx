"use client";

import { useAnalyticsAutomation } from "@/hooks/analytics/useAnalyticsAutomation";
import { PanelShell } from "./panel-shell";
import { SimpleStatTile } from "./kpi-tile";
import { TrendChart } from "./trend-chart";
import { Period } from "@/types/analytics";

interface AnalyticsAutomationPanelProps {
  period: Period;
  dateFrom: string;
  dateTo: string;
}

// GET /analytics/automation returns bare numbers, not MetricBlocks like every other endpoint — no
// growth badges here, since there's no previous_period to compare against.
export function AnalyticsAutomationPanel({ period, dateFrom, dateTo }: AnalyticsAutomationPanelProps) {
  const query = useAnalyticsAutomation(period, dateFrom || undefined, dateTo || undefined);

  return (
    <PanelShell {...query}>
      {(data) => (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <SimpleStatTile label="Workflow completions" value={data.workflow_completions} />
            <SimpleStatTile label="Workflow failures" value={data.workflow_failures} />
            <SimpleStatTile label="Completion rate" value={data.completion_rate_pct} format={(v) => `${v}%`} />
          </div>

          <div className="rounded-xl border border-border bg-card p-4">
            <p className="mb-2 text-[12.5px] font-semibold">Completions — daily trend</p>
            <TrendChart data={data.trend_completions} gradientId="automationCompletionsTrend" />
          </div>

          <div className="rounded-xl border border-border bg-card p-4">
            <p className="mb-2 text-[12.5px] font-semibold">Failures — daily trend</p>
            <TrendChart data={data.trend_failures} gradientId="automationFailuresTrend" />
          </div>
        </div>
      )}
    </PanelShell>
  );
}
