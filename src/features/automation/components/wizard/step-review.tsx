"use client";

import { Badge } from "@/components/ui/badge";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { MATCH_TYPE_LABELS } from "@/constants/matchTypes";
import type { WizardStepProps } from "@/features/automation/components/wizard/wizard-types";

export function StepReview({ data }: WizardStepProps) {
  const { data: accounts } = useInstagramAccounts();
  const account = accounts?.find((a) => a.id === data.instagram_account_id);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="font-heading text-lg font-semibold">Review &amp; publish</h2>
        <p className="text-sm text-muted-foreground">Double-check the details, then publish this automation.</p>
      </div>

      <div className="flex flex-col divide-y divide-border rounded-lg border border-border">
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-sm text-muted-foreground">Account</span>
          <span className="text-sm font-medium">{account?.username ? `@${account.username}` : "—"}</span>
        </div>
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-sm text-muted-foreground">Keyword</span>
          <Badge variant="outline">{data.keyword || "—"}</Badge>
        </div>
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-sm text-muted-foreground">Match type</span>
          <span className="text-sm font-medium">
            {data.match_type ? MATCH_TYPE_LABELS[data.match_type] : "Contains"}
          </span>
        </div>
        <div className="flex items-start justify-between px-4 py-3">
          <span className="text-sm text-muted-foreground">Message</span>
          <p className="max-w-xs text-right text-sm font-medium text-balance">{data.message_template || "—"}</p>
        </div>
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-sm text-muted-foreground">Link</span>
          <span className="max-w-xs truncate text-sm font-medium">{data.link || "—"}</span>
        </div>
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-sm text-muted-foreground">Priority / cooldown</span>
          <span className="text-sm font-medium">
            {data.priority ?? 0} / {data.cooldown_seconds ?? 0}s
          </span>
        </div>
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-sm text-muted-foreground">Max triggers</span>
          <span className="text-sm font-medium">{data.max_triggers_per_user ?? "Unlimited"}</span>
        </div>
        {data.dry_run && (
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-sm text-muted-foreground">Mode</span>
            <Badge variant="outline">Dry run — no DMs will be sent</Badge>
          </div>
        )}
      </div>
    </div>
  );
}
