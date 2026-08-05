"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useRazorpayCheckout } from "@/hooks/payment/useRazorpayCheckout";
import { useVerifyCheckout } from "@/hooks/payment/useVerifyCheckout";
import type { CheckoutResponse } from "@/types/payment";

// Shared by every entry point that ends up with a CheckoutResponse to act on
// — Plans, Renew now, Change plan (immediate), Retry payment. Always the same
// sequence (docs/frontend-integration/08-payment-service.md): open Checkout.js
// in the right mode, verify the widget's own callback signature the instant
// it fires (a marker only, never proof of payment), then hand off to the
// checkout-processing screen, which polls GET /checkout/session/{id} for the
// real, webhook-confirmed outcome.
export function useCheckoutFlow() {
  const { openCheckout } = useRazorpayCheckout();
  const verify = useVerifyCheckout();
  const router = useRouter();

  const runCheckout = useCallback(
    async (response: CheckoutResponse): Promise<boolean> => {
      const opened = await openCheckout(response, {
        onSuccess: async (rzpResponse) => {
          try {
            await verify.mutateAsync({
              razorpay_payment_id: rzpResponse.razorpay_payment_id,
              razorpay_signature: rzpResponse.razorpay_signature,
              ...(response.checkout_type === "order"
                ? { razorpay_order_id: rzpResponse.razorpay_order_id }
                : { razorpay_subscription_id: rzpResponse.razorpay_subscription_id }),
            });
          } catch {
            // Verify failing doesn't mean the payment failed — the
            // checkout-processing poll below is the source of truth either way.
          }
          const sessionId = response.checkout_type === "order" ? response.payment_id : response.subscription_id;
          router.push(`/dashboard/billing/checkout-processing?sessionId=${sessionId}`);
        },
      });
      if (!opened) toast.error("Couldn't load the payment widget. Check your connection and try again.");
      return opened;
    },
    [openCheckout, verify, router]
  );

  return { runCheckout };
}
