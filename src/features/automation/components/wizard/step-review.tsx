"use client";

import { Workflow } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { useInstagramUsernameMap } from "@/hooks/instagram/useInstagramUsername";
import { MATCH_TYPE_LABELS } from "@/constants/matchTypes";
import type { WizardStepProps } from "@/features/automation/components/wizard/wizard-types";

export function StepReview({ data }: WizardStepProps) {
  const { data: accounts } = useInstagramAccounts();
  const usernames = useInstagramUsernameMap(accounts);
  const username = usernames.get(data.instagram_account_id);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="font-heading text-lg font-semibold">Review &amp; publish</h2>
        <p className="text-sm text-muted-foreground">Double-check the details, then publish this automation.</p>
      </div>

      <div className="flex flex-col divide-y divide-border rounded-lg border border-border">
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-sm text-muted-foreground">Account</span>
          <span className="text-sm font-medium">{username ? `@${username}` : "—"}</span>
        </div>
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-sm text-muted-foreground">Applies to</span>
          <Badge variant="outline">{data.instagram_media_id ? "This post only" : "Every post on this account"}</Badge>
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
        {/* Advanced-settings rows only show up here if they were actually
            changed from their defaults — reviewing untouched defaults is
            just noise (guide: progressive disclosure applies to the summary
            too, not just the input step). */}
        {((data.priority ?? 0) !== 0 || (data.cooldown_seconds ?? 0) !== 0) && (
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-sm text-muted-foreground">Priority / cooldown</span>
            <span className="text-sm font-medium">
              {data.priority ?? 0} / {data.cooldown_seconds ?? 0}s
            </span>
          </div>
        )}
        {data.max_triggers_per_user != null && (
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-sm text-muted-foreground">Max triggers</span>
            <span className="text-sm font-medium">{data.max_triggers_per_user}</span>
          </div>
        )}
        {data.dry_run && (
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-sm text-muted-foreground">Mode</span>
            <Badge variant="outline">Test mode — no DMs will be sent</Badge>
          </div>
        )}
      </div>

      <div className="flex items-start gap-3 rounded-lg bg-accent/40 p-3">
        <Workflow className="mt-0.5 size-4 shrink-0 text-primary" />
        <p className="text-xs text-muted-foreground">
          This creates a single-message automation. Want a public reply, to hide the comment, wait for a
          reply, or add buttons? Publish this first, then use <span className="font-medium text-foreground">Build workflow</span> on
          its detail page to add those steps.
        </p>
      </div>
    </div>
  );
}
