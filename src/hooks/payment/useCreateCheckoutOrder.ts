"use client";

import { useMutation } from "@tanstack/react-query";
import { payment } from "@/api/payment";
import { CheckoutOrderInput } from "@/types/payment";

export function useCreateCheckoutOrder() {
  return useMutation({
    mutationFn: ({ input, idempotencyKey }: { input: CheckoutOrderInput; idempotencyKey: string }) =>
      payment.createCheckoutOrder(input, idempotencyKey),
  });
}
