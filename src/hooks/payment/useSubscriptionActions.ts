import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { paymentService } from "@/services/payment.service";
import { qk } from "@/lib/query-keys";
import { ApiError } from "@/lib/api/envelope";
import type { ChangePlanInput } from "@/types/payment";

// POST /subscription/cancel — cache strategy is setQueryData, not invalidate
// (guide §05): the response IS the updated Subscription.
export function useCancelSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (cancelAtPeriodEnd: boolean = true) =>
      paymentService.cancelSubscription({ cancel_at_period_end: cancelAtPeriodEnd }),
    onSuccess: (updated) => {
      qc.setQueryData(qk.subscription, updated);
      toast.success(
        updated.cancel_at_period_end
          ? "Your subscription will cancel at the end of the current billing period."
          : "Your subscription has been cancelled."
      );
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        toast.error("This subscription has already ended.");
      } else {
        toast.error("Couldn't cancel your subscription. Try again.");
      }
    },
  });
}

// POST /subscription/resume — only ever shown/enabled when cancel_at_period_end
// is true and status is still non-terminal (guide §05/§06 §6.17); the button
// itself must not be visible otherwise, so the 409 branches here are a
// defensive fallback, not the primary UX gate.
export function useResumeSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: paymentService.resumeSubscription,
    onSuccess: (updated) => {
      qc.setQueryData(qk.subscription, updated);
      toast.success("Subscription resumed.");
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        toast.error(
          err.message?.toLowerCase().includes("terminal")
            ? "Too late — this subscription's period already ended. Subscribe again to continue."
            : "There was no pending cancellation to resume."
        );
      } else {
        toast.error("Couldn't resume your subscription. Try again.");
      }
    },
  });
}

// POST /subscription/manual-renew — only for renewal_mode: "MANUAL". Returns
// a checkout_type: "order" response, same shape as POST /checkout/order — the
// caller opens Checkout.js with it exactly like a fresh checkout, there's
// nothing to cache here yet (the subscription only updates once that
// checkout's session reaches a terminal state).
export function useManualRenewSubscription() {
  return useMutation({
    mutationFn: paymentService.manualRenewSubscription,
    retry: false,
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        toast.error("This subscription auto-renews — there's nothing to manually renew.");
      } else {
        toast.error("Couldn't start renewal. Try again.");
      }
    },
  });
}

// POST /subscription/change-plan — "next_cycle" (default) has an immediate
// Subscription to cache; "immediate" (upgrade-only) returns a checkout to
// open in Checkout.js instead, same as any other checkout flow.
export function useChangePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ChangePlanInput) => paymentService.changePlan(input),
    retry: false,
    onSuccess: (result) => {
      if (result.effective === "next_cycle") {
        qc.setQueryData(qk.subscription, result.subscription);
        toast.success("Plan change scheduled for your next billing cycle.");
      }
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        toast.error(err.message || "That plan change isn't allowed right now.");
      } else {
        toast.error("Couldn't change your plan. Try again.");
      }
    },
  });
}
