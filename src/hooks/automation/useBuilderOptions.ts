import { useQuery } from "@tanstack/react-query";
import { workflowService } from "@/services/workflow.service";
import { qk } from "@/lib/query-keys";
import { useAuthStore } from "@/store/auth.store";

// Static metadata (step/button/interaction types, supported {{tokens}},
// limits) — cache for the whole session, never hardcode these client-side.
export function useBuilderOptions() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.builderOptions,
    queryFn: workflowService.getBuilderOptions,
    staleTime: Infinity,
    enabled: status === "authenticated",
  });
}
