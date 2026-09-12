"use client";

import { useQuery } from "@tanstack/react-query";
import { review } from "@/api/review";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type { ReviewInboxQuery } from "@/types/review";

/**
 * GAP-3 — owner reviews / private-feedback inbox. `GET /review/reviews` and
 * `GET /review/feedback` are two distinct, server-backed, paginated queries
 * (never client-side filtered/paginated) — see
 * docs/BACKEND_REVIEW_COLLECTOR_GAP3_GAP4_GAP5_CHECKPOINT.md §3/§4.
 *
 * Every filter that changes the result set (business, campaign, location,
 * rating, date range, page) is part of the query key
 * (`qk.reviewInboxReviews`/`reviewInboxFeedback`), so switching businesses or
 * changing any filter always produces a fresh query — never a stale render of
 * another scope's data while the new one loads (React Query shows the
 * previous *query's* cached data only if that exact key was fetched before;
 * a new key always starts from `isPending`, never silently reuses another
 * business's rows).
 *
 * No polling — an inbox is read-on-demand, not a live feed.
 */
export function useReviewInboxReviews(query: ReviewInboxQuery, enabled = true) {
  const status = useAuthStore((s) => s.status);
  const page = query.page ?? 1;
  const pageSize = query.page_size ?? 25;
  return useQuery({
    queryKey: qk.reviewInboxReviews(
      query.business_id,
      query.campaign_id,
      query.location_id,
      query.rating,
      query.date_from,
      query.date_to,
      page,
      pageSize,
    ),
    queryFn: () => review.listReviews({ ...query, page, page_size: pageSize }),
    enabled: enabled && status === "authenticated" && !!query.business_id,
    staleTime: 15_000,
  });
}

export function useReviewInboxFeedback(query: ReviewInboxQuery, enabled = true) {
  const status = useAuthStore((s) => s.status);
  const page = query.page ?? 1;
  const pageSize = query.page_size ?? 25;
  return useQuery({
    queryKey: qk.reviewInboxFeedback(
      query.business_id,
      query.campaign_id,
      query.location_id,
      query.rating,
      query.date_from,
      query.date_to,
      page,
      pageSize,
    ),
    queryFn: () => review.listFeedback({ ...query, page, page_size: pageSize }),
    enabled: enabled && status === "authenticated" && !!query.business_id,
    staleTime: 15_000,
  });
}
