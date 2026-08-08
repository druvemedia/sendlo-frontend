"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { payment } from "@/api/payment";
import { qk } from "@/lib/queryKeys";

export function useCancelSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (cancelAtPeriodEnd?: boolean) => payment.cancelSubscription(cancelAtPeriodEnd),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.subscription });
      qc.invalidateQueries({ queryKey: qk.billingStatus });
    },
  });
}
