"use client";

import { useCallback, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { useGmbLocations } from "@/hooks/gmb/useGmbLocations";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type { GmbReviewSyncStatus } from "@/types/gmb";

export const GMB_REVIEWS_PAGE_SIZE = 20;

/**
 * One page of a location's reviews. The list does NOT include reply workflow state (contract §23),
 * so nothing here fetches or injects it. No automatic retry; the previous page stays visible while
 * the next one loads.
 */
export function useGmbReviews(
  locationId: string | undefined,
  page: number,
  pageSize = GMB_REVIEWS_PAGE_SIZE,
  options: { enabled?: boolean } = {},
) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbReviews(locationId ?? "", page, pageSize),
    queryFn: () => gmb.listReviews(locationId as string, page, pageSize),
    enabled: status === "authenticated" && !!locationId && (options.enabled ?? true),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: false,
    // Keep the previous PAGE visible while the next loads — but only within the same location. Another
    // location's rows must never stand in for this one's while it loads.
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[2] === locationId ? previous : undefined),
  });
}

/** A separate cache from the list. A 404 means the review expired (hard-deleted) or isn't yours —
 * the caller shows "no longer available", never a retryable error. */
export function useGmbReview(reviewId: string | undefined) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbReview(reviewId ?? ""),
    queryFn: () => gmb.getReview(reviewId as string),
    enabled: status === "authenticated" && !!reviewId,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/**
 * Manual review sync. There are deliberately NO timers here.
 *
 *  - `queue()` is `POST /gmb/locations/{id}/sync`. It only QUEUES a sync (contract §4): success is
 *    never read as "reviews are updated", nothing is invalidated by it, and it is never retried.
 *  - `check()` is the user's explicit "Check sync status": it re-reads the location's
 *    `review_sync_status` through the discovery list. That list is a live-Google call limited to
 *    10/60s, and the contract has no cheaper single-location read, so it only ever runs on a click —
 *    never on an interval, on focus, or on mount.
 *  - Only when a check observes a queued sync leaving PENDING (OK / PARTIAL / FAILED) is this
 *    location's reviews list invalidated — once — so the visible list reflects the finished sync.
 */
export function useGmbReviewSync(accountId: string, locationId: string) {
  const qc = useQueryClient();
  const locations = useGmbLocations(accountId);
  const [awaiting, setAwaiting] = useState(false);
  const [checking, setChecking] = useState(false);
  // A ref (not the state above) is the real guard: two calls in the same tick both see the same stale
  // `checking` value, and each would start its own live discovery request.
  const inFlight = useRef(false);
  const [checkError, setCheckError] = useState<unknown>(null);
  const [lastChecked, setLastChecked] = useState<GmbReviewSyncStatus | null>(null);

  const queue = useMutation({
    mutationFn: () => gmb.syncReviews(locationId),
    retry: false,
    onSuccess: () => {
      setAwaiting(true);
      setLastChecked(null);
    },
  });

  const { refetch } = locations;
  const check = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setChecking(true);
    setCheckError(null);
    try {
      const result = await refetch();
      if (result.error) {
        setCheckError(result.error);
        return;
      }
      const location = result.data?.find((l) => l.id === locationId);
      if (!location) return;
      setLastChecked(location.review_sync_status);
      if (awaiting && location.review_sync_status !== "PENDING") {
        setAwaiting(false);
        await qc.invalidateQueries({ queryKey: qk.gmbReviewsAll(locationId) });
      }
    } finally {
      inFlight.current = false;
      setChecking(false);
    }
  }, [refetch, awaiting, locationId, qc]);

  return { queue, check, checking, checkError, awaiting, lastChecked };
}
