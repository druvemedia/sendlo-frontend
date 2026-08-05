"use client";

import Link from "next/link";
import { Zap } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { QueryErrorState } from "@/components/shared/query-error-state";
import { useAutomations } from "@/hooks/automation/useAutomations";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { useInstagramUsernameMap } from "@/hooks/instagram/useInstagramUsername";
import { MATCH_TYPE_LABELS } from "@/constants/matchTypes";

// automation-service exposes no per-automation delivery/click stats (guide
// §00 §3.6 — no analytics service), so this shows the most recently created
// automation instead of a fictional "top performer."
export function TopAutomationCard() {
  const { data: automations, isLoading, isError, error, refetch } = useAutomations();
  const { data: accounts } = useInstagramAccounts();
  const usernames = useInstagramUsernameMap(accounts);

  const latest = automations
    ?.slice()
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
  const username = latest ? usernames.get(latest.instagram_account_id) : undefined;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Latest automation</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading && <Skeleton className="h-28 w-full rounded-lg" />}

        {isError && <QueryErrorState error={error} onRetry={() => refetch()} />}

        {!isLoading && !isError && !latest && (
          <EmptyState
            icon={Zap}
            title="No automations yet"
            description="Create your first automation to see it here."
            action={<Link href="/dashboard/automations/new" className="text-sm font-medium text-primary hover:underline">Create automation</Link>}
          />
        )}

        {latest && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">{latest.keyword}</p>
              <StatusBadge status={latest.enabled ? "active" : "paused"} />
            </div>
            <p className="text-xs text-muted-foreground">{username ? `@${username}` : "Instagram account"}</p>
            <Badge variant="outline" className="w-fit">
              {MATCH_TYPE_LABELS[latest.match_type]}
            </Badge>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
