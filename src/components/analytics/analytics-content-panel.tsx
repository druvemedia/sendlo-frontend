"use client";

import { useAnalyticsContent } from "@/hooks/analytics/useAnalyticsContent";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { PanelShell } from "./panel-shell";
import { SimpleStatTile } from "./kpi-tile";
import { Period } from "@/types/analytics";

interface AnalyticsContentPanelProps {
  period: Period;
  dateFrom: string;
  dateTo: string;
}

// Aggregate totals only — GET /analytics/content has no per-post/per-automation dimension, so this
// is deliberately not a "top-performing post" leaderboard.
export function AnalyticsContentPanel({ period, dateFrom, dateTo }: AnalyticsContentPanelProps) {
  const query = useAnalyticsContent(period, dateFrom || undefined, dateTo || undefined);
  const { data: accounts } = useInstagramAccounts();

  return (
    <PanelShell {...query}>
      {(data) => (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <SimpleStatTile label="Automation executions" value={data.automation_executions} />
            <SimpleStatTile label="Workflow completions" value={data.workflow_completions} />
          </div>

          {data.by_channel_account.length > 0 && (
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="mb-2 text-[12.5px] font-semibold">By account</p>
              <div className="divide-y divide-border">
                {data.by_channel_account.map((row) => {
                  const account = accounts?.find((a) => a.id === row.channel_account_id);
                  return (
                    <div key={row.channel_account_id} className="flex items-center justify-between py-2 text-[12.5px]">
                      <span className="text-muted-foreground">{account?.username ?? row.channel_account_id}</span>
                      <span className="font-medium">{row.value.toLocaleString()}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </PanelShell>
  );
}
