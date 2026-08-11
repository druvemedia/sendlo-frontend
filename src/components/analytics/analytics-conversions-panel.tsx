"use client";

import { ArrowRight } from "lucide-react";
import { useAnalyticsConversions } from "@/hooks/analytics/useAnalyticsConversions";
import { PanelShell } from "./panel-shell";
import { Period } from "@/types/analytics";

interface AnalyticsConversionsPanelProps {
  period: Period;
  dateFrom: string;
  dateTo: string;
}

// A shallow two-stage funnel only (triggered -> sent) — the event stream has no click/button-tap
// level detail, so this deliberately doesn't imply a multi-stage conversion funnel.
export function AnalyticsConversionsPanel({ period, dateFrom, dateTo }: AnalyticsConversionsPanelProps) {
  const query = useAnalyticsConversions(period, dateFrom || undefined, dateTo || undefined);

  return (
    <PanelShell {...query}>
      {(data) => (
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="mb-4 text-[12.5px] font-semibold">Automation triggered → message sent</p>
          <div className="flex items-center justify-center gap-4">
            <div className="rounded-xl border border-border bg-secondary/40 px-5 py-4 text-center">
              <p className="text-[19px] font-semibold tracking-tight">{data.automations_triggered.toLocaleString()}</p>
              <p className="text-[11.5px] text-muted-foreground">Triggered</p>
            </div>
            <ArrowRight className="size-5 shrink-0 text-muted-foreground" />
            <div className="rounded-xl border border-border bg-secondary/40 px-5 py-4 text-center">
              <p className="text-[19px] font-semibold tracking-tight">{data.messages_sent.toLocaleString()}</p>
              <p className="text-[11.5px] text-muted-foreground">Sent</p>
            </div>
          </div>
          <p className="mt-4 text-center text-[13px] text-muted-foreground">
            {data.trigger_to_send_rate_pct === null ? "—" : `${data.trigger_to_send_rate_pct}%`} trigger-to-send rate
          </p>
        </div>
      )}
    </PanelShell>
  );
}
