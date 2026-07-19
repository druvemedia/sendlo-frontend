import { useQuery } from "@tanstack/react-query";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/store/auth.store";
import { qk } from "@/lib/query-keys";

export function useLoginHistory() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.loginHistory,
    queryFn: authService.loginHistory,
    staleTime: 60 * 1000,
    retry: 1,
    enabled: status === "authenticated",
  });
}
