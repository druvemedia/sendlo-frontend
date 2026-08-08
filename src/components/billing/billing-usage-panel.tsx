"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCurrentPlan } from "@/hooks/payment/useCurrentPlan";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { useAutomations } from "@/hooks/automation/useAutomations";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

function UsageBar({ label, used, limit }: { label: string; used: number; limit?: number }) {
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
    </div>
  );
}

export function BillingUsagePanel() {
  const { data: plan, isLoading, isError, error, refetch } = useCurrentPlan();
  const { data: accounts } = useInstagramAccounts();
  const { data: automations } = useAutomations();

  const connectedCount = accounts?.filter((a) => a.connected).length ?? 0;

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

      <div className="mt-4 rounded-xl bg-secondary/60 p-3.5 text-[12px] leading-relaxed text-muted-foreground">
        Message and DM volume aren&apos;t tracked yet — we&apos;ll add this once delivery reporting ships.
      </div>
    </div>
  );
}
