"use client";

import { useQuery } from "@tanstack/react-query";
import { review } from "@/api/review";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";

/**
 * O-01 at-a-glance tile row only — `GET /review/analytics/overview` scoped to a
 * business, last 7 days. This is the ONLY analytics call in FRONTEND-3; the full
 * RC-6 analytics screen (O-10) is FRONTEND-4.
 */
export function useReviewOverview(businessId: string | undefined) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.reviewAnalytics("overview", businessId ?? "", "all", "last_7_days"),
    queryFn: () => review.analyticsOverview({ business_id: businessId as string, period: "last_7_days" }),
    enabled: status === "authenticated" && !!businessId,
    staleTime: 60_000,
    retry: 1,
  });
}
