"use client";

import Link from "next/link";
import { CreditCard } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { QueryErrorState } from "@/components/shared/query-error-state";
import { SubscriptionCard } from "@/features/billing/components/subscription-card";
import { useSubscription } from "@/hooks/payment/useSubscription";

export default function SubscriptionPage() {
  const { data: subscription, isLoading, isError, isNotFound, error, refetch } = useSubscription();

  return (
    <>
      {isLoading && <Skeleton className="h-56 w-full max-w-md rounded-lg" />}

      {/* 404 SubscriptionNotFound means "no subscription yet" — route to Plans,
          not an error state (frontend handbook §05 / §10.2). */}
      {!isLoading && isNotFound && (
        <EmptyState
          icon={CreditCard}
          title="No active subscription"
          description="Choose a plan to get started."
          action={<Button render={<Link href="/dashboard/billing/plans" />}>View plans</Button>}
        />
      )}

      {!isLoading && isError && !isNotFound && <QueryErrorState error={error} onRetry={() => refetch()} />}

      {!isLoading && subscription && <SubscriptionCard subscription={subscription} />}
    </>
  );
}
