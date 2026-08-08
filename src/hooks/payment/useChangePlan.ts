"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { payment } from "@/api/payment";
import { qk } from "@/lib/queryKeys";
import { ChangePlanInput } from "@/types/payment";

export function useChangePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ChangePlanInput) => payment.changePlan(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.subscription });
      qc.invalidateQueries({ queryKey: qk.billingStatus });
      qc.invalidateQueries({ queryKey: qk.currentPlan });
    },
  });
}
