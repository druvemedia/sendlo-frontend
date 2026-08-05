import { useMutation } from "@tanstack/react-query";
import { workflowService } from "@/services/workflow.service";

// Debounce the caller by ~300-500ms in the builder UI — this is the
// live "preview" check, never a substitute for the publish endpoint's own
// (identical) validation.
export function useAnalyzeWorkflow() {
  return useMutation({ mutationFn: workflowService.analyzeWorkflow, retry: false });
}
