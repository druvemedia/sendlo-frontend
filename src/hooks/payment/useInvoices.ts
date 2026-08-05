import { useQuery } from "@tanstack/react-query";
import { paymentService } from "@/services/payment.service";
import { qk } from "@/lib/query-keys";
import { useAuthStore } from "@/store/auth.store";

export function useInvoices() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.invoices,
    queryFn: paymentService.listInvoices,
    staleTime: 60 * 1000,
    retry: 1,
    enabled: status === "authenticated",
  });
}
