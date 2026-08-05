import { useMutation } from "@tanstack/react-query";
import { paymentService } from "@/services/payment.service";
import type { CreateCheckoutInput } from "@/types/payment";

// POST /checkout/order — no query to invalidate on success itself; the
// subscription/payment only becomes "real" after the widget's success
// callback AND the follow-up poll of qk.subscription/qk.payments (guide §05).
// retry: false — a client-generated Idempotency-Key already makes a retried
// identical request safe, but an automatic silent retry on a genuine 409/502
// would just resurface the same error; let the caller decide to resubmit.
export function useCreateCheckout() {
  return useMutation({
    mutationFn: (input: CreateCheckoutInput) => paymentService.createCheckout(input),
    retry: false,
  });
}
