import { useQuery } from "@tanstack/react-query";
import { paymentService } from "@/services/payment.service";
import { qk } from "@/lib/query-keys";
import { useAuthStore } from "@/store/auth.store";

// GET /billing/status never 404s (a Free user gets subscription_status: "NONE",
// plan: null) — the single-call entry point for the billing portal, preferred
// over composing GET /subscription + GET /plans/{id} yourself.
export function useBillingStatus() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.billingStatus,
    queryFn: paymentService.getBillingStatus,
    staleTime: 30 * 1000,
    retry: 1,
    enabled: status === "authenticated",
  });
}
