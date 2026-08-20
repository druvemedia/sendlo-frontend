"use client";

import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useBillingStatus } from "@/hooks/payment/useBillingStatus";
import { useSubscription } from "@/hooks/payment/useSubscription";
import { useCancelSubscription } from "@/hooks/payment/useCancelSubscription";
import { useResumeSubscription } from "@/hooks/payment/useResumeSubscription";
import { useManualRenew } from "@/hooks/payment/useManualRenew";
import { useVerifyCheckout } from "@/hooks/payment/useVerifyCheckout";
import { useCheckoutSession } from "@/hooks/payment/useCheckoutSession";
import { openRazorpayCheckout } from "@/lib/razorpay";
import { useQueryClient } from "@tanstack/react-query";
import { qk } from "@/lib/queryKeys";
import { cn } from "@/lib/utils";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

const STATUS_TONE: Record<string, string> = {
  ACTIVE: "bg-success/15 text-success",
  TRIAL: "bg-success/15 text-success",
  PAST_DUE: "bg-warning/15 text-warning",
  PENDING: "bg-secondary text-muted-foreground",
  CANCELLED: "bg-secondary text-muted-foreground",
  EXPIRED: "bg-destructive/15 text-destructive",
  NONE: "bg-secondary text-muted-foreground",
};

export function BillingOverviewPanel() {
  const { data: status, isLoading, isError, error, refetch } = useBillingStatus();
  const { data: subscription } = useSubscription();
  const cancel = useCancelSubscription();
  const resume = useResumeSubscription();
  const manualRenew = useManualRenew();
  const verify = useVerifyCheckout();
  const qc = useQueryClient();
  const [sessionId, setSessionId] = useState<string | null>(null);
  const { data: session } = useCheckoutSession(sessionId);

  useEffect(() => {
    if (session?.state === "PAID") {
      qc.invalidateQueries({ queryKey: qk.billingStatus });
      qc.invalidateQueries({ queryKey: qk.subscription });
      qc.invalidateQueries({ queryKey: qk.currentPlan });
      qc.invalidateQueries({ queryKey: qk.payments });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.state]);

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (isError || !status) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6">
        <p className="text-[15px] font-semibold tracking-tight">Overview</p>
        <div className="mt-4 rounded-xl bg-destructive/10 p-3.5 text-[12.5px] text-destructive">
          {error instanceof ApiError ? getDisplayMessage(error) : "Couldn't load your billing status."}
        </div>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const onFreeTier = status.subscription_status === "NONE" || !status.plan;

  async function handleManualRenew() {
    try {
      const checkout = await manualRenew.mutateAsync();
      if (checkout.checkout_type === "order") {
        openRazorpayCheckout({
          key: checkout.razorpay_key_id,
          amount: checkout.amount,
          currency: checkout.currency,
          name: "Sendlo",
          order_id: checkout.order_id,
          // Same widget-handler → verify → poll-session pattern as every other checkout path here —
          // the widget's own success callback is not proof of payment on its own.
          handler: (response) => {
            verify.mutate({
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              razorpay_order_id: response.razorpay_order_id,
            });
            setSessionId(checkout.payment_id);
          },
        });
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? getDisplayMessage(err) : "Couldn't start renewal.");
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <p className="text-[15px] font-semibold tracking-tight">Overview</p>
      <p className="mt-0.5 text-xs text-muted-foreground">What you&apos;re on right now.</p>

      {sessionId && session && (
        <div
          className={cn(
            "mt-4 rounded-xl p-3.5 text-[12.5px] font-medium",
            session.state === "PAID"
              ? "bg-success/10 text-success"
              : session.state === "FAILED" || session.state === "EXPIRED" || session.state === "CANCELLED"
                ? "bg-destructive/10 text-destructive"
                : "bg-secondary text-muted-foreground"
          )}
        >
          {session.state === "PAID"
            ? "Payment confirmed — your subscription is renewed."
            : session.state === "FAILED" || session.state === "EXPIRED" || session.state === "CANCELLED"
              ? `Payment ${session.state.toLowerCase()}. ${session.failure_reason ?? ""}`
              : "Confirming your payment…"}
        </div>
      )}

      <div className="mt-5 rounded-2xl border border-border p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[19px] font-bold tracking-tight">{onFreeTier ? "Free" : status.plan!.name}</p>
            {!onFreeTier && (
              <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                ₹{(status.plan!.amount / 100).toLocaleString()} / {status.plan!.billing_interval === "YEARLY" ? "year" : "month"}
              </p>
            )}
          </div>
          <span className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold ${STATUS_TONE[status.subscription_status]}`}>
            {status.subscription_status === "NONE" ? "Free plan" : status.subscription_status}
          </span>
        </div>

        {!onFreeTier && (
          <div className="mt-4 flex flex-wrap gap-6">
            {status.next_billing && (
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">Next billing</p>
                <p className="mt-0.5 text-[13px] font-semibold">{format(new Date(status.next_billing), "MMM d, yyyy")}</p>
              </div>
            )}
            {status.renewal_mode && (
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">Billing</p>
                <p className="mt-0.5 text-[13px] font-semibold">
                  {status.renewal_mode === "AUTO" ? "Auto-renews" : "Renew manually"}
                </p>
              </div>
            )}
          </div>
        )}

        {status.subscription_status === "PAST_DUE" && (
          <div className="mt-4 rounded-xl bg-warning/10 p-3.5 text-[12px] leading-relaxed text-warning">
            Your last payment didn&apos;t go through. You&apos;re in a grace period — everything keeps working while we
            retry.
          </div>
        )}
      </div>

      {!onFreeTier && (
        <div className="mt-4 flex flex-wrap gap-2">
          {subscription?.cancel_at_period_end ? (
            <Button variant="outline" size="sm" disabled={resume.isPending} onClick={() => resume.mutate()}>
              Resume subscription
            </Button>
          ) : (
            <>
              <Button
                variant="ghost"
                size="sm"
                disabled={cancel.isPending}
                onClick={() => {
                  if (window.confirm("Cancel your subscription? You'll keep access until the end of this billing period.")) {
                    cancel.mutate(true);
                  }
                }}
              >
                Cancel subscription
              </Button>
              <button
                type="button"
                disabled={cancel.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      "Cancel immediately? This ends your access right away instead of at the end of the billing period — this can't be undone."
                    )
                  ) {
                    cancel.mutate(false);
                  }
                }}
                className="text-[11.5px] font-medium text-muted-foreground underline decoration-dotted underline-offset-2 hover:text-destructive disabled:opacity-50"
              >
                Cancel immediately instead
              </button>
            </>
          )}
          {status.renewal_mode === "MANUAL" && (
            <Button variant="outline" size="sm" disabled={manualRenew.isPending} onClick={handleManualRenew}>
              Renew now
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
