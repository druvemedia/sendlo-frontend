"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { businessAnalytics } from "@/api/businessAnalytics";
import { qk } from "@/lib/queryKeys";
import { ApiError } from "@/services/error";
import { useAuthStore } from "@/store/authStore";
import type { AnalyticsRange } from "@/types/businessAnalytics";

/** Database reads only on the server, so one retry is harmless — but never for an answer that won't change. */
const retry = (count: number, error: Error) =>
  count < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500);

function useAnalyticsQuery<T>(key: ReturnType<typeof qk.businessAnalytics>, queryFn: () => Promise<T>, enabled: boolean) {
  const authenticated = useAuthStore((s) => s.status) === "authenticated";
  return useQuery({
    queryKey: key,
    queryFn,
    enabled: enabled && authenticated,
    staleTime: 60_000,
    retry,
    // A new date range keeps the old figures (dimmed) until the new ones are there. Another location never does: one
    // location's numbers must not stand under another's name, not even for a moment.
    placeholderData: (previous, query) => (query?.queryKey[2] === key[2] ? previous : undefined),
  });
}

export const useAnalyticsLocations = () =>
  useAnalyticsQuery(qk.businessAnalytics("locations"), businessAnalytics.getLocations, true);

export const useGooglePerformance = (range: AnalyticsRange, locationId?: string, enabled = true) =>
  useAnalyticsQuery(
    qk.businessAnalytics("performance", locationId, range),
    () => businessAnalytics.getPerformance(range, locationId),
    enabled,
  );

export const useGoogleKeywords = (locationId?: string, month?: string, enabled = true) =>
  useAnalyticsQuery(
    qk.businessAnalytics("keywords", locationId, undefined, month),
    () => businessAnalytics.getKeywords(locationId, month),
    enabled,
  );

export const useReviewsSection = (range: AnalyticsRange, locationId?: string, enabled = true) =>
  useAnalyticsQuery(
    qk.businessAnalytics("reviews", locationId, range),
    () => businessAnalytics.getReviews(range, locationId),
    enabled,
  );

export const usePostsSection = (range: AnalyticsRange, locationId?: string, enabled = true) =>
  useAnalyticsQuery(
    qk.businessAnalytics("posts", locationId, range),
    () => businessAnalytics.getPosts(range, locationId),
    enabled,
  );

export const useGmbAutomationSection = (range: AnalyticsRange, locationId?: string, enabled = true) =>
  useAnalyticsQuery(
    qk.businessAnalytics("automation", locationId, range),
    () => businessAnalytics.getAutomation(range, locationId),
    enabled,
  );

export const useAnalyticsInsights = (range: AnalyticsRange, locationId?: string, enabled = true) =>
  useAnalyticsQuery(
    qk.businessAnalytics("insights", locationId, range),
    () => businessAnalytics.getInsights(range, locationId),
    enabled,
  );

export const useLocationComparison = (range: AnalyticsRange, enabled = true) =>
  useAnalyticsQuery(qk.businessAnalytics("compare-locations", undefined, range), () => businessAnalytics.compareLocations(range), enabled);

export const useQrSummary = (range: AnalyticsRange, gmbLocationId?: string, enabled = true) =>
  useAnalyticsQuery(
    qk.businessAnalytics("qr", gmbLocationId, range),
    () => businessAnalytics.getQrSummary(range, gmbLocationId),
    enabled,
  );

export const useInstagramSummary = (range: AnalyticsRange, enabled = true) =>
  useAnalyticsQuery(qk.businessAnalytics("instagram", undefined, range), () => businessAnalytics.getInstagramSummary(range), enabled);

/** The one write on these screens. Not retried and not applied before the server has checked both owners. */
export function useLinkGoogleLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ locationId, gmbLocationId }: { locationId: string; gmbLocationId: string | null }) =>
      businessAnalytics.linkGoogleLocation(locationId, gmbLocationId),
    retry: false,
    onSuccess: (location) => {
      qc.setQueryData(qk.reviewLocation(location.id), location);
      return qc.invalidateQueries({ queryKey: qk.businessAnalyticsPart("qr") });
    },
  });
}
