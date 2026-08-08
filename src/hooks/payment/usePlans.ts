"use client";

import { useQuery } from "@tanstack/react-query";
import { payment } from "@/api/payment";
import { qk } from "@/lib/queryKeys";

export function usePlans() {
  return useQuery({
    queryKey: qk.plans,
    queryFn: payment.listPlans,
    staleTime: 5 * 60_000,
  });
}
