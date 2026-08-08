"use client";

import { useQuery } from "@tanstack/react-query";
import { payment } from "@/api/payment";
import { qk } from "@/lib/queryKeys";

export function useCurrentPlan() {
  return useQuery({
    queryKey: qk.currentPlan,
    queryFn: payment.getCurrentPlan,
    staleTime: 30_000,
  });
}
