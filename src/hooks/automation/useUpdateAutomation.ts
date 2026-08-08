"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { automation } from "@/api/automation";
import { qk } from "@/lib/queryKeys";
import { Automation, AutomationUpdateInput } from "@/types/automation";

/** Optimistic — `enabled` is specifically the one field worth it (single boolean, low-risk to roll
 * back), per docs/frontend-handbook/07-state-management.md §7.9 and §13.2. */
export function useUpdateAutomation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: AutomationUpdateInput }) => automation.update(id, input),
    onMutate: async ({ id, input }) => {
      await qc.cancelQueries({ queryKey: qk.automations });
      const previous = qc.getQueryData<Automation[]>(qk.automations);
      if (previous) {
        qc.setQueryData<Automation[]>(
          qk.automations,
          previous.map((a) => (a.id === id ? { ...a, ...input } : a))
        );
      }
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) qc.setQueryData(qk.automations, context.previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.automations }),
  });
}
