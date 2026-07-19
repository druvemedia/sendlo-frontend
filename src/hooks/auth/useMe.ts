import { useQuery } from "@tanstack/react-query";
import { authService } from "@/services/auth.service";
import { qk } from "@/lib/query-keys";
import { useAuthStore } from "@/store/auth.store";

export function useMe() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.me,
    queryFn: authService.me,
    staleTime: 5 * 60 * 1000,
    retry: 1,
    enabled: status === "authenticated",
  });
}
