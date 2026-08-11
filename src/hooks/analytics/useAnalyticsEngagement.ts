"use client";

import { useQuery } from "@tanstack/react-query";
import { analytics } from "@/api/analytics";
import { qk } from "@/lib/queryKeys";
import { Period } from "@/types/analytics";

export function useAnalyticsEngagement(period: Period, dateFrom?: string, dateTo?: string) {
  return useQuery({
    queryKey: qk.analyticsEngagement(period, dateFrom, dateTo),
    queryFn: () => analytics.getEngagement({ period, date_from: dateFrom, date_to: dateTo }),
  });
}
