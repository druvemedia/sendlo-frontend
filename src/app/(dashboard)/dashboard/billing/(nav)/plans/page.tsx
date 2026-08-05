"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CreditCard } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { QueryErrorState } from "@/components/shared/query-error-state";
import { PlanCard } from "@/features/billing/components/plan-card";
import { usePlanCatalog } from "@/hooks/payment/usePlanCatalog";
import { useCreateCheckout } from "@/hooks/payment/useCreateCheckout";
import { useCheckoutFlow } from "@/hooks/payment/useCheckoutFlow";
import { qk } from "@/lib/query-keys";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api/envelope";
import type { RenewalMode } from "@/types/payment";

export default function PlansPage() {
  const { data: catalog, isLoading, isError, error, refetch } = usePlanCatalog();
  const checkout = useCreateCheckout();
  const { runCheckout } = useCheckoutFlow();
  const router = useRouter();
  const qc = useQueryClient();

  // Client-generated per attempt (docs/frontend-integration/08-payment-service.md)
  // — a stable string per click; the button is disabled immediately via
  // checkout.isPending so a second click can't fire a second, differently-keyed
  // request while the first is in flight.
  function startCheckout(planId: string, renewalMode?: RenewalMode) {
    const idempotencyKey = crypto.randomUUID();
    checkout.mutate(
      { planId, renewalMode, idempotencyKey },
      {
        onSuccess: (result) => runCheckout(result),
        onError: (err) => {
          if (err instanceof ApiError && err.status === 404) {
            toast.error("This plan is no longer available.");
            qc.invalidateQueries({ queryKey: qk.planCatalog });
          } else if (err instanceof ApiError && err.status === 409) {
            const msg = (err.message || "").toLowerCase();
            if (msg.includes("subscription")) {
              toast.error(err.message || "You already have an active subscription.");
              router.push("/dashboard/billing/subscription");
            } else {
              toast.error(err.message || "Checkout already in progress. Please wait.");
            }
          } else {
            toast.error("Couldn't start checkout. Try again.");
          }
        },
      }
    );
  }

  function pendingModeFor(planId: string): RenewalMode | "order" | null {
    if (!checkout.isPending || checkout.variables?.planId !== planId) return null;
    return checkout.variables.renewalMode ?? "order";
  }

  return (
    <>
      {isLoading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-56 rounded-lg" />
          ))}
        </div>
      )}

      {isError && <QueryErrorState error={error} onRetry={() => refetch()} />}

      {!isLoading && !isError && catalog?.plans.length === 0 && (
        <EmptyState icon={CreditCard} title="No plans available" description="There's nothing to purchase yet." />
      )}

      {!isLoading && catalog && catalog.plans.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {catalog.plans.map((plan) => (
            <PlanCard
              key={plan.id ?? plan.slug}
              plan={plan}
              onBuy={(planId) => startCheckout(planId)}
              onSubscribe={(planId, renewalMode) => startCheckout(planId, renewalMode)}
              pendingRenewalMode={pendingModeFor(plan.id ?? "")}
            />
          ))}
        </div>
      )}
    </>
  );
}
