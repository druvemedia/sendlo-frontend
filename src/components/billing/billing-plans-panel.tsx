"use client";

import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { usePlans } from "@/hooks/payment/usePlans";
import { useBillingStatus } from "@/hooks/payment/useBillingStatus";
import { useCreateCheckoutOrder } from "@/hooks/payment/useCreateCheckoutOrder";
import { useVerifyCheckout } from "@/hooks/payment/useVerifyCheckout";
import { useCheckoutSession } from "@/hooks/payment/useCheckoutSession";
import { useChangePlan } from "@/hooks/payment/useChangePlan";
import { openRazorpayCheckout } from "@/lib/razorpay";
import { CatalogPlanEntry, CheckoutResponse } from "@/types/payment";
import { useQueryClient } from "@tanstack/react-query";
import { qk } from "@/lib/queryKeys";
import { cn } from "@/lib/utils";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

function formatAmount(plan: CatalogPlanEntry): string {
  if (plan.amount == null) return plan.customizable ? "Custom" : "₹0";
  return `₹${(plan.amount / 100).toLocaleString()}`;
}

export function BillingPlansPanel() {
  const { data: catalog, isLoading, isError, error, refetch } = usePlans();
  const { data: status } = useBillingStatus();
  const createOrder = useCreateCheckoutOrder();
  const changePlan = useChangePlan();
  const verify = useVerifyCheckout();
  const qc = useQueryClient();

  const [purchasingSlug, setPurchasingSlug] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const { data: session } = useCheckoutSession(sessionId);
  // Only meaningful for a plan where both modes are actually allowed — see renewalMode usage below.
  const [renewalModeBySlug, setRenewalModeBySlug] = useState<Record<string, "AUTO" | "MANUAL">>({});

  const hasActiveSubscription = Boolean(status?.plan);

  async function runCheckout(checkout: CheckoutResponse) {
    if (checkout.checkout_type === "order") {
      await openRazorpayCheckout({
        key: checkout.razorpay_key_id,
        amount: checkout.amount,
        currency: checkout.currency,
        name: "Sendlo",
        order_id: checkout.order_id,
        handler: (response) => {
          verify.mutate({
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
            razorpay_order_id: response.razorpay_order_id,
          });
          setSessionId(checkout.payment_id);
        },
        modal: { ondismiss: () => setPurchasingSlug(null) },
      });
    } else {
      await openRazorpayCheckout({
        key: checkout.razorpay_key_id,
        name: "Sendlo",
        subscription_id: checkout.provider_subscription_id,
        handler: (response) => {
          verify.mutate({
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
            razorpay_subscription_id: response.razorpay_subscription_id,
          });
          setSessionId(checkout.subscription_id);
        },
        modal: { ondismiss: () => setPurchasingSlug(null) },
      });
    }
  }

  async function handleBuy(plan: CatalogPlanEntry) {
    if (!plan.id) return;
    setPurchasingSlug(plan.slug);
    try {
      // An existing subscriber picking a different plan is a plan change, not a new purchase —
      // POST /checkout/order would 409 (SubscriptionAlreadyExists) for this caller otherwise.
      // Default `effective` (server defaults to "next_cycle") — no immediate-vs-scheduled picker here.
      if (hasActiveSubscription) {
        const result = await changePlan.mutateAsync({ plan_id: plan.id });
        if (result.effective === "immediate") {
          await runCheckout(result.checkout);
        } else {
          setPurchasingSlug(null);
          toast.success(`Your plan will switch to ${plan.display.display_name ?? plan.name} at the next billing cycle.`);
        }
        return;
      }

      // A plan that only allows one mode must still get that mode explicitly — the backend's own
      // "AUTO if omitted" default would 409 (RenewalModeNotAllowed) for a MANUAL-only plan.
      const renewalMode = plan.allow_auto_subscription
        ? (renewalModeBySlug[plan.slug] ?? "AUTO")
        : plan.allow_manual_payment
          ? "MANUAL"
          : undefined;
      const checkout = await createOrder.mutateAsync({
        input: { plan_id: plan.id, renewal_mode: renewalMode },
        idempotencyKey: crypto.randomUUID(),
      });
      await runCheckout(checkout);
    } catch (err) {
      setPurchasingSlug(null);
      toast.error(err instanceof ApiError ? getDisplayMessage(err) : "Couldn't start checkout.");
    }
  }

  useEffect(() => {
    if (session?.state === "PAID") {
      qc.invalidateQueries({ queryKey: qk.billingStatus });
      qc.invalidateQueries({ queryKey: qk.subscription });
      qc.invalidateQueries({ queryKey: qk.currentPlan });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.state]);

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <p className="text-[15px] font-semibold tracking-tight">Plans &amp; Upgrade</p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Switch anytime — changes apply next billing cycle unless you choose immediate upgrade.
      </p>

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
            ? "Payment confirmed — your plan is updated."
            : session.state === "FAILED" || session.state === "EXPIRED" || session.state === "CANCELLED"
              ? `Payment ${session.state.toLowerCase()}. ${session.failure_reason ?? ""}`
              : "Confirming your payment…"}
        </div>
      )}

      {isLoading ? (
        <Loader2 className="mt-6 size-5 animate-spin text-muted-foreground" />
      ) : isError || !catalog ? (
        <div className="mt-4 rounded-xl bg-destructive/10 p-3.5 text-[12.5px] text-destructive">
          {error instanceof ApiError ? getDisplayMessage(error) : "Couldn't load plans."}
          <Button variant="outline" size="sm" className="mt-3 block" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="mt-5 grid gap-3.5 sm:grid-cols-3">
          {catalog.plans.map((plan) => {
            const isCurrent = status?.plan?.id != null && plan.id === status.plan.id;
            const isFreeCurrent = !status?.plan && plan.slug === "free";
            const current = isCurrent || isFreeCurrent;
            const cta = plan.display.cta ?? "BUY_NOW";
            const purchasing = purchasingSlug === plan.slug && (createOrder.isPending || changePlan.isPending);
            // renewal_mode only applies to a brand-new subscription — an existing subscriber changing
            // plans keeps their current renewal mode, the backend doesn't ask for one on that path.
            const canPickRenewalMode = !hasActiveSubscription && plan.allow_auto_subscription && plan.allow_manual_payment;
            const selectedRenewalMode = renewalModeBySlug[plan.slug] ?? "AUTO";

            return (
              <div
                key={plan.slug}
                className={cn(
                  "relative rounded-2xl border p-4.5",
                  current ? "border-primary bg-accent" : "border-border"
                )}
              >
                {current && (
                  <span className="absolute -top-2.5 left-4 rounded-full bg-primary px-2.5 py-0.5 text-[9.5px] font-bold text-white">
                    Current plan
                  </span>
                )}
                <p className="text-[13.5px] font-bold">{plan.display.display_name ?? plan.name}</p>
                <p className="mt-1.5 text-[19px] font-bold">
                  {formatAmount(plan)}
                  {plan.amount != null && (
                    <small className="text-[11px] font-medium text-muted-foreground">
                      /{plan.billing_interval === "YEARLY" ? "yr" : "mo"}
                    </small>
                  )}
                </p>
                <ul className="mt-3.5 mb-4 space-y-1.5">
                  {plan.limits.accounts != null && (
                    <li className="flex items-start gap-1.5 text-[11.5px]">
                      <Check className="mt-0.5 size-3 shrink-0 text-success" strokeWidth={3} />
                      {plan.limits.accounts === -1 ? "Unlimited" : plan.limits.accounts} Instagram account
                      {plan.limits.accounts === 1 ? "" : "s"}
                    </li>
                  )}
                  {plan.limits.automations != null && (
                    <li className="flex items-start gap-1.5 text-[11.5px]">
                      <Check className="mt-0.5 size-3 shrink-0 text-success" strokeWidth={3} />
                      {plan.limits.automations === -1 ? "Unlimited" : plan.limits.automations} automations
                    </li>
                  )}
                  {plan.features.instagram?.interactive_buttons && (
                    <li className="flex items-start gap-1.5 text-[11.5px]">
                      <Check className="mt-0.5 size-3 shrink-0 text-success" strokeWidth={3} />
                      Buttons &amp; public reply
                    </li>
                  )}
                  {plan.features.support?.priority && (
                    <li className="flex items-start gap-1.5 text-[11.5px]">
                      <Check className="mt-0.5 size-3 shrink-0 text-success" strokeWidth={3} />
                      Priority support
                    </li>
                  )}
                </ul>

                {current ? (
                  <Button variant="outline" size="sm" className="w-full" disabled>
                    Your plan
                  </Button>
                ) : cta === "CONTACT_SALES" ? (
                  <Button variant="outline" size="sm" className="w-full" disabled>
                    {plan.display.button_text ?? "Contact Sales"}
                  </Button>
                ) : cta === "COMING_SOON" ? (
                  <Button variant="outline" size="sm" className="w-full" disabled>
                    Coming Soon
                  </Button>
                ) : (
                  <>
                    {canPickRenewalMode && (
                      <div className="mb-2 inline-flex w-full rounded-lg border border-border bg-secondary p-0.5 text-[10.5px] font-medium">
                        <button
                          type="button"
                          onClick={() => setRenewalModeBySlug((m) => ({ ...m, [plan.slug]: "AUTO" }))}
                          className={cn(
                            "flex-1 rounded-md py-1 transition-colors",
                            selectedRenewalMode === "AUTO" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                          )}
                        >
                          Auto-renew
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenewalModeBySlug((m) => ({ ...m, [plan.slug]: "MANUAL" }))}
                          className={cn(
                            "flex-1 rounded-md py-1 transition-colors",
                            selectedRenewalMode === "MANUAL" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                          )}
                        >
                          Pay manually
                        </button>
                      </div>
                    )}
                    <Button size="sm" className="w-full" disabled={purchasing || !plan.id} onClick={() => handleBuy(plan)}>
                      {purchasing
                        ? "Opening checkout…"
                        : hasActiveSubscription
                          ? "Switch plan"
                          : (plan.display.button_text ?? (cta === "START_TRIAL" ? "Start Trial" : "Upgrade"))}
                    </Button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
