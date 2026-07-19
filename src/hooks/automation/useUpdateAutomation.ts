import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { automationService } from "@/services/automation.service";
import { qk } from "@/lib/query-keys";
import { ApiError } from "@/lib/api/envelope";
import type { Automation, AutomationUpdateInput } from "@/types/automation";

// Optimistic update — pays off most for the extremely common "toggle enabled"
// action, but works generically for any partial edit. Guide §04 §5: on a 409
// (stale `version` — either a duplicate-keyword collision or a concurrent
// edit, indistinguishable from the response shape alone), roll back AND
// refetch, since other fields may also be stale, not just the one just sent.
export function useUpdateAutomation(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AutomationUpdateInput) => automationService.update(id, payload),
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: qk.automation(id) });
      const previous = queryClient.getQueryData<Automation>(qk.automation(id));
      queryClient.setQueryData<Automation>(qk.automation(id), (old) => old && { ...old, ...payload });
      return { previous };
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(qk.automation(id), updated);
      queryClient.invalidateQueries({ queryKey: qk.automations });
    },
    onError: (err, _payload, context) => {
      if (context?.previous) queryClient.setQueryData(qk.automation(id), context.previous);
      if (err instanceof ApiError && err.status === 409) {
        toast.error("This automation was changed elsewhere — reload and try again");
        queryClient.invalidateQueries({ queryKey: qk.automation(id) });
      } else {
        toast.error("Couldn't save that change");
      }
    },
  });
}
