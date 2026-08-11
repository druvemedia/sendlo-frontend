"use client";

import { useQuery } from "@tanstack/react-query";
import { analytics } from "@/api/analytics";
import { qk } from "@/lib/queryKeys";

// Static dictionary — same response regardless of any filter, safe to cache indefinitely.
export function useAnalyticsMetricDefinitions() {
  return useQuery({
    queryKey: qk.analyticsMetricDefinitions,
    queryFn: analytics.getMetricDefinitions,
    staleTime: Infinity,
  });
}
