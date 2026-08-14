"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCurrentPlan } from "@/hooks/payment/useCurrentPlan";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { useAutomations } from "@/hooks/automation/useAutomations";
import { useUsageSummary } from "@/hooks/usage/useUsageSummary";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

function UsageBar({
  label,
  used,
  limit,
  breakdown,
}: {
  label: string;
  used: number;
  limit?: number;
  breakdown?: string;
}) {
  const unlimited = limit == null || limit === -1;
  const pct = unlimited ? 0 : Math.min(100, Math.round((used / Math.max(limit, 1)) * 100));
  return (
    <div className="mb-5 last:mb-0">
      <div className="mb-1.5 flex justify-between text-[12.5px]">
        <b className="font-semibold">{label}</b>
        <span className="tabular-nums text-muted-foreground">{unlimited ? `${used} · Unlimited` : `${used} of ${limit}`}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
        <div className="h-full rounded-full bg-primary" style={{ width: unlimited ? "8%" : `${pct}%` }} />
      </div>
      {breakdown && <p className="mt-1.5 text-[11px] text-muted-foreground">{breakdown}</p>}
    </div>
  );
}

export function BillingUsagePanel() {
  const { data: plan, isLoading, isError, error, refetch } = useCurrentPlan();
  const { data: accounts } = useInstagramAccounts();
  const { data: automations } = useAutomations();
  const { data: usageData, isLoading: usageLoading, isError: usageIsError, error: usageError, refetch: refetchUsage } = useUsageSummary();

  const connectedCount = accounts?.filter((a) => a.connected).length ?? 0;

  const messages = usageData?.find((m) => m.metric === "monthly_messages");
  const dm = usageData?.find((m) => m.metric === "monthly_dm");
  const comments = usageData?.find((m) => m.metric === "monthly_comments");
  const runs = usageData?.find((m) => m.metric === "automation_runs");

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <p className="text-[15px] font-semibold tracking-tight">Usage</p>
      <p className="mt-0.5 text-xs text-muted-foreground">What&apos;s counted against your plan&apos;s limits.</p>

      {isLoading ? (
        <Loader2 className="mt-6 size-5 animate-spin text-muted-foreground" />
      ) : isError || !plan ? (
        <div className="mt-4 rounded-xl bg-destructive/10 p-3.5 text-[12.5px] text-destructive">
          {error instanceof ApiError ? getDisplayMessage(error) : "Couldn't load usage."}
          <Button variant="outline" size="sm" className="mt-3 block" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="mt-5">
          <UsageBar label="Instagram accounts" used={connectedCount} limit={plan.limits.accounts} />
          <UsageBar label="Automations" used={automations?.length ?? 0} limit={plan.limits.automations} />
        </div>
      )}

      <div className="mt-5 border-t border-border pt-5">
        <p className="mb-3 text-[13px] font-semibold">This billing period</p>
        {usageLoading ? (
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        ) : usageIsError ? (
          <div className="rounded-xl bg-destructive/10 p-3.5 text-[12.5px] text-destructive">
            {usageError instanceof ApiError ? getDisplayMessage(usageError) : "Couldn't load message usage."}
            <Button variant="outline" size="sm" className="mt-3 block" onClick={() => refetchUsage()}>
              Try again
            </Button>
          </div>
        ) : (
          <>
            {messages && (
              <UsageBar
                label="Messages sent"
                used={messages.used}
                limit={messages.limit}
                breakdown={
                  dm && comments
                    ? `Direct messages: ${dm.used} · Public replies: ${comments.used} — both count against the total above`
                    : undefined
                }
              />
            )}
            {runs && <UsageBar label="Automation runs" used={runs.used} limit={runs.limit} />}
          </>
        )}
      </div>
    </div>
  );
}
