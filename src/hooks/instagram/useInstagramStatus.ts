import { useQuery } from "@tanstack/react-query";
import { instagramService } from "@/services/instagram.service";
import { qk } from "@/lib/query-keys";
import { useAuthStore } from "@/store/auth.store";

// Polling is the only way to learn an OAuth flow completed in another
// tab/window (no WebSocket/SSE exists — guide §04 §3.3). Poll only while
// disconnected; stop once connected.
export function useInstagramStatus() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.instagramStatus,
    queryFn: instagramService.status,
    staleTime: 0,
    retry: 1,
    enabled: status === "authenticated",
    refetchInterval: (query) => (query.state.data?.connected ? false : 4000),
  });
}
