"use client";

import { useQuery } from "@tanstack/react-query";
import { payment } from "@/api/payment";
import { qk } from "@/lib/queryKeys";

export function useInvoices() {
  return useQuery({
    queryKey: qk.invoices,
    queryFn: payment.listInvoices,
    staleTime: 60_000,
  });
}
