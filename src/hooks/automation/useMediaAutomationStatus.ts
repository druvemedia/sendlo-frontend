import { useQuery } from "@tanstack/react-query";
import { automationService } from "@/services/automation.service";
import { qk } from "@/lib/query-keys";

// One call per gallery page with every visible media id, not one per card —
// see docs/WORKFLOW_ENGINE_INTEGRATION.md §3.
export function useMediaAutomationStatus(mediaIds: string[]) {
  return useQuery({
    queryKey: qk.mediaAutomationStatus(mediaIds),
    queryFn: () => automationService.getMediaStatus(mediaIds),
    enabled: mediaIds.length > 0,
    staleTime: 30 * 1000,
  });
}
