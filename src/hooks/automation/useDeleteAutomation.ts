import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { automationService } from "@/services/automation.service";
import { qk } from "@/lib/query-keys";

// No optimistic removal — a delete is destructive enough that a brief
// loading state is preferable to an optimistic removal that has to be
// undone on failure. Guide §04 §5.
export function useDeleteAutomation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => automationService.remove(id),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.automations });
      toast.success("Automation deleted");
    },
    onError: () => toast.error("Couldn't delete the automation"),
  });
}
