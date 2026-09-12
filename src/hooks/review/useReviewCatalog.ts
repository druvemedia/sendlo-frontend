"use client";

import { useQuery } from "@tanstack/react-query";
import { review } from "@/api/review";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";

/**
 * GAP-5 — real niche/service catalog discovery, replacing the free-form
 * `niche_id` workflow. Global reference data (no business scoping), so a
 * longer `staleTime` than the owner's own resources is appropriate — the
 * catalog changes only through admin-service (GAP-1), not anything the
 * console itself writes.
 */
export function useReviewCatalog(includeInactive = false) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.reviewCatalog(includeInactive),
    queryFn: () => review.getCatalog(includeInactive),
    enabled: status === "authenticated",
    staleTime: 5 * 60_000,
  });
}
