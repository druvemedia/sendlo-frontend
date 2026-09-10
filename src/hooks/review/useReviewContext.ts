"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { review } from "@/api/review";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type { BusinessContextContent } from "@/types/review";

/**
 * O-09 — business context. `GET` returns `{ versions[], active_owner,
 * active_super_admin }` (verified flat shape — no `content` nesting). `POST`
 * creates a new BUSINESS_OWNER version and auto-activates it (history immutable).
 */
export function useBusinessContext(businessId: string | undefined) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.reviewContext(businessId ?? ""),
    queryFn: () => review.getBusinessContext(businessId as string),
    enabled: status === "authenticated" && !!businessId,
    staleTime: 30_000,
  });
}

export function useSaveBusinessContext(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (content: BusinessContextContent) => review.saveBusinessContext(businessId, content),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.reviewContext(businessId) }),
  });
}

export function useActivateContextVersion(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (versionId: string) => review.activateBusinessContextVersion(businessId, versionId),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.reviewContext(businessId) }),
  });
}
