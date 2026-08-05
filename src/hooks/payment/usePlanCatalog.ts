import { useQuery } from "@tanstack/react-query";
import { paymentService } from "@/services/payment.service";
import { qk } from "@/lib/query-keys";
import { useAuthStore } from "@/store/auth.store";

// GET /plans returns a PlanCatalog ({ features, plans }), not a bare array
// (Payment Service 2.0.1) — plans always includes synthesized Free/Enterprise
// entries alongside real, seeded rows. Rarely changes — no plan-authoring
// endpoint exists at all.
export function usePlanCatalog() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.planCatalog,
    queryFn: paymentService.listPlans,
    staleTime: 5 * 60 * 1000,
    retry: 1,
    enabled: status === "authenticated",
  });
}
