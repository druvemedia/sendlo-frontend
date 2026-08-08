"use client";

import { useQuery } from "@tanstack/react-query";
import { payment } from "@/api/payment";
import { qk } from "@/lib/queryKeys";

export function useBillingStatus() {
  return useQuery({
    queryKey: qk.billingStatus,
    queryFn: payment.getBillingStatus,
    staleTime: 30_000,
  });
}
