"use client";

import { useQuery } from "@tanstack/react-query";
import { usage } from "@/api/usage";
import { qk } from "@/lib/queryKeys";

export function useUsageSummary() {
  return useQuery({
    queryKey: qk.usageSummary,
    queryFn: usage.getSummary,
    staleTime: 30_000,
  });
}
