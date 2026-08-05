import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { paymentService } from "@/services/payment.service";
import { ApiError } from "@/lib/api/envelope";

// POST /payments/{id}/retry — only a FAILED one-time or MANUAL-renewal
// payment. Returns a fresh checkout to open in Checkout.js exactly like any
// other checkout; track checkout.payment_id through GET /checkout/session,
// not the top-level (original, failed) payment_id.
export function useRetryPayment() {
  return useMutation({
    mutationFn: (paymentId: string) => paymentService.retryPayment(paymentId),
    retry: false,
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        toast.error("This payment can't be retried.");
      } else {
        toast.error("Couldn't retry this payment. Try again.");
      }
    },
  });
}
