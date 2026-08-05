import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { workflowService } from "@/services/workflow.service";
import { qk } from "@/lib/query-keys";
import type { WorkflowPublishInput } from "@/types/workflow";

export function usePublishWorkflow(automationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: WorkflowPublishInput) => workflowService.publishWorkflow(automationId, input),
    retry: false,
    onSuccess: (workflow) => {
      qc.setQueryData(qk.workflow(automationId), workflow);
      qc.invalidateQueries({ queryKey: qk.automation(automationId) });
      qc.invalidateQueries({ queryKey: qk.automations });
      toast.success(`Workflow published — version ${workflow.version}`);
    },
    onError: () => toast.error("Couldn't publish this workflow. Check the errors above and try again."),
  });
}
