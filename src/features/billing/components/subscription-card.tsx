"use client";

import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { usePlanCatalog } from "@/hooks/payment/usePlanCatalog";
import { useCancelSubscription, useManualRenewSubscription, useResumeSubscription } from "@/hooks/payment/useSubscriptionActions";
import { useCheckoutFlow } from "@/hooks/payment/useCheckoutFlow";
import { formatDate, formatPaise } from "@/lib/format";
import type { Subscription } from "@/types/payment";

const STATUS_MAP: Record<Subscription["status"], string> = {
  PENDING: "pending",
  TRIAL: "active",
  ACTIVE: "active",
  PAST_DUE: "expiring",
  CANCELLED: "inactive",
  EXPIRED: "inactive",
};

export function SubscriptionCard({ subscription }: { subscription: Subscription }) {
  const { data: catalog } = usePlanCatalog();
  const plan = catalog?.plans.find((p) => p.id === subscription.plan_id);
  const cancel = useCancelSubscription();
  const resume = useResumeSubscription();
  const manualRenew = useManualRenewSubscription();
  const { runCheckout } = useCheckoutFlow();

  const canResume = subscription.cancel_at_period_end && !["CANCELLED", "EXPIRED"].includes(subscription.status);
  const inGrace = subscription.status === "PAST_DUE" && subscription.grace_until && new Date(subscription.grace_until) > new Date();

  async function handleManualRenew() {
    const checkout = await manualRenew.mutateAsync();
    await runCheckout(checkout);
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <CardTitle>{plan?.display.display_name ?? plan?.name ?? "Subscription"}</CardTitle>
          <Badge variant="outline">{subscription.renewal_mode === "AUTO" ? "Auto-renews" : "Manual renewal"}</Badge>
        </div>
        <StatusBadge status={STATUS_MAP[subscription.status]} />
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {plan && plan.amount !== null && plan.currency && (
          <p className="text-sm text-muted-foreground">
            {formatPaise(plan.amount, plan.currency)}{" "}
            {plan.billing_interval !== "ONE_TIME" && `/ ${plan.billing_interval?.toLowerCase()}`}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3 text-sm">
          {subscription.trial_end && (
            <div>
              <p className="text-muted-foreground">Trial ends</p>
              <p className="font-medium">{formatDate(subscription.trial_end)}</p>
            </div>
          )}
          {subscription.current_period_end && (
            <div>
              <p className="text-muted-foreground">Current period ends</p>
              <p className="font-medium">{formatDate(subscription.current_period_end)}</p>
            </div>
          )}
        </div>

        {subscription.status === "PAST_DUE" && (
          <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400">
            {inGrace
              ? `Your last renewal payment failed — you're still fully covered until ${formatDate(subscription.grace_until!)}.`
              : "Your last renewal payment failed and your grace period has ended."}{" "}
            {subscription.renewal_mode === "AUTO"
              ? "There's no self-service way to update your payment method today; if Razorpay's retries keep failing, cancel and re-subscribe."
              : "Renew now to keep your access."}
          </p>
        )}

        {subscription.cancel_at_period_end && subscription.status !== "CANCELLED" && (
          <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
            Cancels at the end of the current billing period
            {subscription.current_period_end ? ` (${formatDate(subscription.current_period_end)})` : ""}.
          </p>
        )}

        {subscription.pending_plan_id && subscription.pending_plan_id !== subscription.plan_id && (
          <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
            Your plan will change at the start of your next billing period.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {subscription.renewal_mode === "MANUAL" && (
            <Button variant="outline" onClick={handleManualRenew} disabled={manualRenew.isPending}>
              {manualRenew.isPending && <Loader2 className="size-4 animate-spin" />}
              Renew now
            </Button>
          )}

          <Button variant="outline" render={<Link href="/dashboard/billing/plans" />}>
            Change plan
          </Button>

          {canResume && (
            <Button variant="outline" onClick={() => resume.mutate()} disabled={resume.isPending}>
              {resume.isPending && <Loader2 className="size-4 animate-spin" />}
              Resume subscription
            </Button>
          )}

          {!subscription.cancel_at_period_end && !["CANCELLED", "EXPIRED"].includes(subscription.status) && (
            <>
              <Button
                variant="outline"
                onClick={() => cancel.mutate(true)}
                disabled={cancel.isPending}
              >
                {cancel.isPending && <Loader2 className="size-4 animate-spin" />}
                Cancel subscription
              </Button>

              <AlertDialog>
                <AlertDialogTrigger render={<Button variant="ghost" className="text-destructive" />}>
                  Cancel immediately instead
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Cancel immediately?</AlertDialogTitle>
                    <AlertDialogDescription>
                      You&apos;ll lose access right now instead of at the end of your current billing
                      period. This can&apos;t be undone — you&apos;d need to subscribe again to regain
                      access.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Never mind</AlertDialogCancel>
                    <AlertDialogAction
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      onClick={() => cancel.mutate(false)}
                    >
                      Cancel immediately
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
