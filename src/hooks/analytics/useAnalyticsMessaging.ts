"use client";

import { useQuery } from "@tanstack/react-query";
import { analytics } from "@/api/analytics";
import { qk } from "@/lib/queryKeys";
import { Period } from "@/types/analytics";

export function useAnalyticsMessaging(period: Period, dateFrom?: string, dateTo?: string, channelAccountId?: string) {
  return useQuery({
    queryKey: qk.analyticsMessaging(period, dateFrom, dateTo, channelAccountId),
    queryFn: () => analytics.getMessaging({ period, date_from: dateFrom, date_to: dateTo, channel_account_id: channelAccountId }),
  });
}
