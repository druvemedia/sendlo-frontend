import { useMutation } from "@tanstack/react-query";
import { workflowService } from "@/services/workflow.service";

// Dry-run only — no cooldown/trigger-counter writes, no real Meta call,
// nothing sent. The only way a creator can preview a workflow before it's live.
export function useTestAutomation() {
  return useMutation({ mutationFn: workflowService.testAutomation, retry: false });
}
