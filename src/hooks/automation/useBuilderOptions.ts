"use client";

import { useQuery } from "@tanstack/react-query";
import { automation } from "@/api/automation";
import { qk } from "@/lib/queryKeys";

// Static metadata (step types, limits, supported variables) — cache aggressively, per doc guidance.
export function useBuilderOptions() {
  return useQuery({
    queryKey: qk.builderOptions,
    queryFn: automation.getBuilderOptions,
    staleTime: Infinity,
  });
}
