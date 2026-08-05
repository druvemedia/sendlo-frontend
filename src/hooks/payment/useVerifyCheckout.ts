import { useMutation } from "@tanstack/react-query";
import { paymentService } from "@/services/payment.service";

// POST /checkout/verify — writes only a client_verified_at marker, never
// activates anything. Call immediately when the Razorpay widget's handler
// fires, purely so the success page can show "confirming…" instantly instead
// of a blank screen; the real state transition is GET /checkout/session
// leaving CREATED/PENDING/VERIFYING. Idempotent — safe to retry.
export function useVerifyCheckout() {
  return useMutation({
    mutationFn: paymentService.verifyCheckout,
    retry: false,
  });
}
