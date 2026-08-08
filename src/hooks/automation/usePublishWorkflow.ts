"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { automation } from "@/api/automation";
import { qk } from "@/lib/queryKeys";
import { WorkflowPublishInput } from "@/types/workflow";

export function usePublishWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ automationId, input }: { automationId: string; input: WorkflowPublishInput }) =>
      automation.publishWorkflow(automationId, input),
    onSuccess: (workflow, { automationId }) => {
      qc.setQueryData(qk.automationWorkflow(automationId), workflow);
      qc.invalidateQueries({ queryKey: qk.automations });
    },
  });
}
