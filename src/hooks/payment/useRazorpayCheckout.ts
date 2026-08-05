"use client";

import { useCallback } from "react";
import type { CheckoutResponse } from "@/types/payment";

const RAZORPAY_SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") return resolve(false);
    if (window.Razorpay) return resolve(true);
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${RAZORPAY_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.src = RAZORPAY_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

// Payment Service 2.0: BOTH the one-time (checkout_type: "order") and
// recurring (checkout_type: "subscription") paths now open the same in-app
// Checkout.js widget — order_id mode vs. subscription_id mode. short_url is a
// fallback link only (e.g. a payment-reminder email), never the primary UX —
// do not redirect there. Script loaded lazily so pages that never touch
// billing don't pay the cost.
export function useRazorpayCheckout() {
  const openCheckout = useCallback(
    async (
      response: CheckoutResponse,
      handlers: { onSuccess: (result: RazorpayHandlerResponse) => void; onDismiss?: () => void }
    ): Promise<boolean> => {
      const ready = await loadRazorpayScript();
      if (!ready || !window.Razorpay) return false;

      const options: RazorpayCheckoutOptions =
        response.checkout_type === "order"
          ? {
              key: response.razorpay_key_id,
              order_id: response.order_id,
              amount: response.amount,
              currency: response.currency,
              name: "Sendlo",
              description: response.plan.name,
              handler: handlers.onSuccess,
              modal: { ondismiss: handlers.onDismiss },
            }
          : {
              key: response.razorpay_key_id,
              subscription_id: response.provider_subscription_id,
              name: "Sendlo",
              description: response.plan.name,
              handler: handlers.onSuccess,
              modal: { ondismiss: handlers.onDismiss },
            };

      new window.Razorpay(options).open();
      return true;
    },
    []
  );

  return { openCheckout };
}
