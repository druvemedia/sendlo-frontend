import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/store/auth.store";
import { qk } from "@/lib/query-keys";

export function useSessions() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.sessions,
    queryFn: authService.sessions,
    staleTime: 0,
    retry: 1,
    enabled: status === "authenticated",
  });
}

// Logs the caller out too (unlike password/change) — guide §01 §8. The
// consuming component is responsible for clearing the store + redirecting
// once this resolves, same as useLogout.
export function useRevokeAllSessions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authService.revokeAllSessions,
    retry: false,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.sessions }),
  });
}
