"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { automation } from "@/api/automation";
import { qk } from "@/lib/queryKeys";

export function useDeleteAutomation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => automation.delete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.automations }),
  });
}
