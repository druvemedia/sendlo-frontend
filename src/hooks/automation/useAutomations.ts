import { useQuery } from "@tanstack/react-query";
import { automationService } from "@/services/automation.service";
import { qk } from "@/lib/query-keys";
import { useAuthStore } from "@/store/auth.store";

// GET /automation returns every one of the caller's automations, unpaginated
// — server always orders priority DESC, created_at ASC. Guide §04 §6.
export function useAutomations() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.automations,
    queryFn: automationService.list,
    staleTime: 30 * 1000,
    retry: 1,
    enabled: status === "authenticated",
  });
}
