"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { automation } from "@/api/automation";
import { qk } from "@/lib/queryKeys";
import { AutomationCreateInput } from "@/types/automation";

export function useCreateAutomation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AutomationCreateInput) => automation.create(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.automations }),
  });
}
