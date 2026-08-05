import { useQuery } from "@tanstack/react-query";
import { paymentService } from "@/services/payment.service";
import { qk } from "@/lib/query-keys";
import { useAuthStore } from "@/store/auth.store";

// Post-checkout confirmation polling lives on useCheckoutSession now (Payment
// Service 2.0's GET /checkout/session/{id}), not here — this list is
// invalidated once that session reaches a terminal state.
export function usePayments() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.payments,
    queryFn: paymentService.listPayments,
    staleTime: 30 * 1000,
    retry: 1,
    enabled: status === "authenticated",
  });
}
