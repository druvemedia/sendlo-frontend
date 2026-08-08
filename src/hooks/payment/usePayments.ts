"use client";

import { useQuery } from "@tanstack/react-query";
import { payment } from "@/api/payment";
import { qk } from "@/lib/queryKeys";

export function usePayments() {
  return useQuery({
    queryKey: qk.payments,
    queryFn: payment.listPayments,
    staleTime: 30_000,
  });
}
