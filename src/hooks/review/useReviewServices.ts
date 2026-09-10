"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { review } from "@/api/review";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type { SetBusinessServicesInput } from "@/types/review";

/**
 * O-06 — the service adopt-list. `services` is `[]` and `niche_id` is `null`
 * until the business has a niche (there is NO niche catalog endpoint — GAP-5).
 */
export function useServiceOfferings(businessId: string | undefined) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.reviewServiceOfferings(businessId ?? ""),
    queryFn: () => review.getServiceOfferings(businessId as string),
    enabled: status === "authenticated" && !!businessId,
    staleTime: 30_000,
  });
}

export function useSetServiceOfferings(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SetBusinessServicesInput) => review.setServiceOfferings(businessId, input),
    onSuccess: (data) => qc.setQueryData(qk.reviewServiceOfferings(businessId), data),
  });
}
