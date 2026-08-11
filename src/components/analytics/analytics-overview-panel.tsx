"use client";

import { useAnalyticsOverview } from "@/hooks/analytics/useAnalyticsOverview";
import { PanelShell } from "./panel-shell";
import { KpiTile, SimpleStatTile } from "./kpi-tile";
import { Period } from "@/types/analytics";

interface AnalyticsOverviewPanelProps {
  period: Period;
  dateFrom: string;
  dateTo: string;
}

export function AnalyticsOverviewPanel({ period, dateFrom, dateTo }: AnalyticsOverviewPanelProps) {
  const query = useAnalyticsOverview(period, dateFrom || undefined, dateTo || undefined);

  return (
    <PanelShell {...query}>
      {(data) => (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <KpiTile label="Messages sent" block={data.messages_sent} />
          <KpiTile label="Automation executions" block={data.automation_executions} />
          <KpiTile label="Workflow completions" block={data.workflow_completions} />
          <KpiTile label="Workflow failures" block={data.workflow_failures} />
          <KpiTile label="Followers" block={data.followers_count} />
          <KpiTile label="Posts" block={data.media_count} />
          <SimpleStatTile
            label="Workflow completion rate"
            value={data.workflow_completion_rate_pct}
            format={(v) => `${v}%`}
          />
        </div>
      )}
    </PanelShell>
  );
}
