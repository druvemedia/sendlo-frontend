"use client";

import { useMutation } from "@tanstack/react-query";
import { payment } from "@/api/payment";
import { CheckoutVerifyInput } from "@/types/payment";

/** Only verifies Razorpay's own callback signature — never activates anything. Safe to call
 * repeatedly. The real confirmation is polling `GET /checkout/session/{id}` afterward. */
export function useVerifyCheckout() {
  return useMutation({
    mutationFn: (input: CheckoutVerifyInput) => payment.verifyCheckout(input),
  });
}
