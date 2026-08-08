"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { payment } from "@/api/payment";
import { qk } from "@/lib/queryKeys";

export function useResumeSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: payment.resumeSubscription,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.subscription });
      qc.invalidateQueries({ queryKey: qk.billingStatus });
    },
  });
}
