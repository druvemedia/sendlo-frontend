"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUsageSummary } from "@/hooks/usage/useUsageSummary";

/** Adaptive by design, same pattern as SetupProgress — renders nothing once there's nothing to flag.
 * monthly_dm/monthly_comments/automation_runs never produce a live, catchable error anywhere else in
 * the app (they're enforced inside async background workers) — this is the only place a creator finds
 * out before automations silently stop firing. See docs/frontend-integration/10-usage-service.md. */
export function UsageWarningCard() {
  const { data } = useUsageSummary();
  if (!data) return null;

  const nearLimit = data.filter((m) => m.limit !== -1 && m.used / m.limit >= 0.9);
  if (nearLimit.length === 0) return null;

  return (
    <section className="rounded-2xl border border-warning/30 bg-warning/5 p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning">
          <AlertTriangle className="size-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold tracking-tight">Approaching your plan limit</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {nearLimit.map((m) => `${m.label} (${m.used} of ${m.limit})`).join(", ")} — automations may stop
            working once you hit the cap.
          </p>
          <Button size="sm" className="mt-3 rounded-lg" render={<Link href="/billing?tab=plans" />}>
            Upgrade plan
          </Button>
        </div>
      </div>
    </section>
  );
}
