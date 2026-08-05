import { useQuery } from "@tanstack/react-query";
import { paymentService } from "@/services/payment.service";
import { qk } from "@/lib/query-keys";
import { useAuthStore } from "@/store/auth.store";

// GET /plans/current — never 404s ("Free" + free-tier defaults with no
// subscription). payment-service tracks no usage counts, only caps — combine
// with automation-service's/instagram-service's own list endpoints for a
// "12 of 50 used" style display.
export function useCurrentPlan() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.currentPlan,
    queryFn: paymentService.getCurrentPlan,
    staleTime: 5 * 60 * 1000,
    retry: 1,
    enabled: status === "authenticated",
  });
}
