import { useQuery } from "@tanstack/react-query";
import { paymentService } from "@/services/payment.service";
import { qk } from "@/lib/query-keys";
import { useAuthStore } from "@/store/auth.store";
import { ApiError } from "@/lib/api/envelope";

// GET /subscription 404s ("SubscriptionNotFound") mean "no subscription yet" —
// not an error, so retry is disabled specifically for 404 (guide §05/§10.2:
// "treat this as show the pricing page, not an error state").
//
// Post-checkout confirmation polling lives on useCheckoutSession now (Payment
// Service 2.0's GET /checkout/session/{id}), not here — this hook is invalidated
// once that session reaches a terminal state, so a plain staleTime is enough.
export function useSubscription() {
  const status = useAuthStore((s) => s.status);
  const query = useQuery({
    queryKey: qk.subscription,
    queryFn: paymentService.getSubscription,
    staleTime: 30 * 1000,
    retry: (failureCount, error) => (error as ApiError).status !== 404 && failureCount < 1,
    enabled: status === "authenticated",
  });

  // A 404 here is the documented "no subscription" state, not a fetch failure.
  const isNotFound = query.error instanceof ApiError && query.error.status === 404;

  return { ...query, isNotFound };
}
