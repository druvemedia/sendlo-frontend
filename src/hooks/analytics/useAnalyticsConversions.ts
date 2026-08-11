"use client";

import { useQuery } from "@tanstack/react-query";
import { analytics } from "@/api/analytics";
import { qk } from "@/lib/queryKeys";
import { Period } from "@/types/analytics";

export function useAnalyticsConversions(period: Period, dateFrom?: string, dateTo?: string) {
  return useQuery({
    queryKey: qk.analyticsConversions(period, dateFrom, dateTo),
    queryFn: () => analytics.getConversions({ period, date_from: dateFrom, date_to: dateTo }),
  });
}
