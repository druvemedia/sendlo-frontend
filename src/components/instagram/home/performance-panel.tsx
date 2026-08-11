"use client";

import Link from "next/link";
import { Loader2, Plus, FileText, RefreshCw, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KpiTile, SimpleStatTile } from "@/components/analytics/kpi-tile";
import { TrendChart } from "@/components/analytics/trend-chart";
import { useAnalyticsOverview } from "@/hooks/analytics/useAnalyticsOverview";
import { useAnalyticsMessaging } from "@/hooks/analytics/useAnalyticsMessaging";
import { Automation } from "@/types/automation";
import { InstagramAccount } from "@/types/instagram";
import { cn } from "@/lib/utils";

interface PerformancePanelProps {
  account?: InstagramAccount;
  automations: Automation[];
  onConnectAnother: () => void;
  connectPending?: boolean;
}

/** Home tab — a basic dashboard reusing the same analytics-service data/components as /analytics.
 * `overview` has no per-channel filter (a backend gap, not a frontend choice — see AGENTS/session
 * notes), so those tiles are workspace-wide; `messaging`'s trend is the one endpoint that accepts
 * `channel_account_id`, so that chart is scoped to this account specifically. */
export function PerformancePanel({ account, automations, onConnectAnother, connectPending }: PerformancePanelProps) {
  const overview = useAnalyticsOverview("last_7_days");
  const messaging = useAnalyticsMessaging("last_7_days", undefined, undefined, account?.id);

  const topRules = [...automations].sort((a, b) => Number(b.enabled) - Number(a.enabled)).slice(0, 3);

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">This week</p>
        <Link href="/analytics" className="flex items-center gap-1 text-[12px] font-medium text-primary hover:underline">
          View full analytics
          <ArrowRight className="size-3.5" />
        </Link>
      </div>

      {overview.isLoading || !overview.data ? (
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <KpiTile label="Messages sent" block={overview.data.messages_sent} />
          <KpiTile label="Automation executions" block={overview.data.automation_executions} />
          <SimpleStatTile label="Completion rate" value={overview.data.workflow_completion_rate_pct} format={(v) => `${v}%`} />
          <KpiTile label="Followers" block={overview.data.followers_count} />
        </div>
      )}

      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="mb-1 flex items-baseline justify-between">
          <p className="text-[13px] font-semibold">Messages sent</p>
          <p className="text-[11.5px] text-muted-foreground">Updated hourly</p>
        </div>
        {messaging.isLoading || !messaging.data ? (
          <Loader2 className="mt-3 size-5 animate-spin text-muted-foreground" />
        ) : (
          <TrendChart data={messaging.data.trend} gradientId="homeMessagingTrend" />
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-[1.5fr_1fr]">
        <div className="rounded-2xl border border-border bg-card p-5">
          <div className="mb-1 flex items-baseline justify-between">
            <p className="text-[13px] font-semibold">Top Auto Replies</p>
            <p className="text-[11.5px] text-muted-foreground">{automations.length} total</p>
          </div>
          {topRules.length === 0 ? (
            <p className="mt-3 rounded-xl bg-secondary/60 p-4 text-center text-[12.5px] text-muted-foreground">
              No Auto Replies yet — create your first one to see it here.
            </p>
          ) : (
            <div className="mt-2 divide-y divide-border">
              {topRules.map((rule) => (
                <div key={rule.id} className="flex items-center gap-2.5 py-2.5">
                  <span className="w-fit rounded-lg border border-border px-2.5 py-1 text-[12px] font-semibold">
                    &ldquo;{rule.keyword}&rdquo;
                  </span>
                  <span className={cn("size-1.5 shrink-0 rounded-full", rule.enabled ? "bg-success" : "bg-border")} />
                  <span className="ml-auto text-[12px] text-muted-foreground">{rule.enabled ? "Active" : "Paused"}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="mb-3 text-[13px] font-semibold">Quick actions</p>
          <div className="space-y-2">
            <Button className="w-full justify-start" render={<Link href="/instagram/auto-replies/new" />}>
              <Plus className="size-3.5" />
              Create Auto Reply
            </Button>
            <Button variant="outline" className="w-full justify-start" render={<Link href="/instagram?section=templates" />}>
              <FileText className="size-3.5" />
              New template
            </Button>
            <Button variant="outline" className="w-full justify-start" disabled={connectPending} onClick={onConnectAnother}>
              <RefreshCw className="size-3.5" />
              Connect another account
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
