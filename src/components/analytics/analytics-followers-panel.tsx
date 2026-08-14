"use client";

import { TrendingUp, TrendingDown } from "lucide-react";
import { useAnalyticsFollowers } from "@/hooks/analytics/useAnalyticsFollowers";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { PanelShell } from "./panel-shell";
import { TrendChart } from "./trend-chart";
import { cn } from "@/lib/utils";
import { Period } from "@/types/analytics";

interface AnalyticsFollowersPanelProps {
  period: Period;
  dateFrom: string;
  dateTo: string;
}

export function AnalyticsFollowersPanel({ period, dateFrom, dateTo }: AnalyticsFollowersPanelProps) {
  const query = useAnalyticsFollowers(period, dateFrom || undefined, dateTo || undefined);
  const { data: accounts } = useInstagramAccounts();
  const connected = accounts?.some((a) => a.connected) ?? false;

  return (
    <PanelShell {...query}>
      {(data) =>
        data.current_followers === null ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-6 text-center">
            <p className="text-[13px] text-muted-foreground">
              {connected
                ? "No follower data yet — this updates roughly once a day, check back soon."
                : "Connect an Instagram account to see follower analytics."}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-card p-5">
              <p className="text-[11.5px] font-medium text-muted-foreground">Followers</p>
              <div className="mt-1.5 flex items-baseline gap-2.5">
                <p className="text-[26px] font-semibold tracking-tight">{data.current_followers.toLocaleString()}</p>
                {data.growth_pct !== null && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold",
                      data.growth_pct >= 0 ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"
                    )}
                  >
                    {data.growth_pct >= 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                    {Math.abs(data.growth_pct)}%
                  </span>
                )}
              </div>
              {data.followers_gained !== null && (
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                  {data.followers_gained >= 0 ? "+" : ""}
                  {data.followers_gained.toLocaleString()} this period
                </p>
              )}
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
              <p className="mb-2 text-[12.5px] font-semibold">Daily trend</p>
              <TrendChart data={data.trend} gradientId="followersTrend" />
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
        )
      }
    </PanelShell>
  );
}
