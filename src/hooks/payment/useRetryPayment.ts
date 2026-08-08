"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { payment } from "@/api/payment";
import { qk } from "@/lib/queryKeys";

export function useRetryPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (paymentId: string) => payment.retryPayment(paymentId),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.payments }),
  });
}
