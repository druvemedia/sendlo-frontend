import { useQuery } from "@tanstack/react-query";
import { automationService } from "@/services/automation.service";
import { qk } from "@/lib/query-keys";

export function useAutomation(id: string) {
  return useQuery({
    queryKey: qk.automation(id),
    queryFn: () => automationService.get(id),
    staleTime: 30 * 1000,
    retry: 1,
    enabled: !!id,
  });
}
