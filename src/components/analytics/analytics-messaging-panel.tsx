"use client";

import { useState } from "react";
import { useAnalyticsMessaging } from "@/hooks/analytics/useAnalyticsMessaging";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { PanelShell } from "./panel-shell";
import { KpiTile } from "./kpi-tile";
import { TrendChart } from "./trend-chart";
import { Period } from "@/types/analytics";

interface AnalyticsMessagingPanelProps {
  period: Period;
  dateFrom: string;
  dateTo: string;
}

export function AnalyticsMessagingPanel({ period, dateFrom, dateTo }: AnalyticsMessagingPanelProps) {
  const { data: accounts } = useInstagramAccounts();
  const connectedAccounts = accounts?.filter((a) => a.connected) ?? [];
  const [channelAccountId, setChannelAccountId] = useState<string | undefined>(undefined);

  const query = useAnalyticsMessaging(period, dateFrom || undefined, dateTo || undefined, channelAccountId);

  return (
    <div className="space-y-3">
      {connectedAccounts.length > 1 && (
        <select
          value={channelAccountId ?? ""}
          onChange={(e) => setChannelAccountId(e.target.value || undefined)}
          aria-label="Filter by Instagram account"
          className="h-9 rounded-lg border border-input bg-transparent px-2.5 text-[12.5px] outline-none"
        >
          <option value="">All accounts</option>
          {connectedAccounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.username ?? a.name ?? a.id}
            </option>
          ))}
        </select>
      )}

      <PanelShell {...query}>
        {(data) => (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <KpiTile label="Messages sent" block={data.messages_sent} />
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
              <p className="mb-2 text-[12.5px] font-semibold">Daily trend</p>
              <TrendChart data={data.trend} gradientId="messagingTrend" />
            </div>

            {!channelAccountId && data.by_channel_account.length > 0 && (
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="mb-2 text-[12.5px] font-semibold">By account</p>
                <div className="divide-y divide-border">
                  {data.by_channel_account.map((row) => {
                    const account = connectedAccounts.find((a) => a.id === row.channel_account_id);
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
    </div>
  );
}
