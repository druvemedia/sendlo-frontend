"use client";

import Link from "next/link";
import { Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { QueryErrorState } from "@/components/shared/query-error-state";
import { AutomationCard } from "@/features/automation/components/automation-card";
import { useAutomations } from "@/hooks/automation/useAutomations";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { useInstagramUsernameMap } from "@/hooks/instagram/useInstagramUsername";

export function AutomationsGrid() {
  const { data: automations, isLoading, isError, error, refetch } = useAutomations();
  const { data: accounts } = useInstagramAccounts();
  const usernames = useInstagramUsernameMap(accounts);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-44 rounded-lg" />
        ))}
      </div>
    );
  }

  if (isError) {
    return <QueryErrorState error={error} onRetry={() => refetch()} />;
  }

  if (!automations || automations.length === 0) {
    return (
      <EmptyState
        icon={Zap}
        title="No automations yet"
        description="Create your first automation to start turning comments into DMs."
        action={<Button render={<Link href="/dashboard/automations/new" />}>Create automation</Button>}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {automations.map((automation) => (
        <AutomationCard
          key={automation.id}
          automation={automation}
          username={usernames.get(automation.instagram_account_id)}
        />
      ))}
    </div>
  );
}
