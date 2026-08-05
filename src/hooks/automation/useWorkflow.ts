import { useQuery } from "@tanstack/react-query";
import { workflowService } from "@/services/workflow.service";
import { qk } from "@/lib/query-keys";
import { ApiError } from "@/lib/api/envelope";

// 404 here means "no published workflow yet" (indistinguishable from a real
// not-found at the response-shape level) — treat it as the empty
// builder/legacy state, not an error. See docs/WORKFLOW_ENGINE_INTEGRATION.md §4.
export function useWorkflow(automationId: string) {
  const query = useQuery({
    queryKey: qk.workflow(automationId),
    queryFn: () => workflowService.getWorkflow(automationId),
    retry: (failureCount, error) => (error as ApiError).status !== 404 && failureCount < 1,
    enabled: !!automationId,
  });
  const isNotFound = query.error instanceof ApiError && query.error.status === 404;
  return { ...query, isNotFound };
}
