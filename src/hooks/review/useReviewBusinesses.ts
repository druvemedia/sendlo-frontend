"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { review } from "@/api/review";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type { BusinessCreateInput, BusinessUpdateInput } from "@/types/review";

/** O-01 — the owner's businesses (owner-scoped server-side; not-owned → 404). */
export function useReviewBusinesses() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.reviewBusinesses,
    queryFn: review.listBusinesses,
    enabled: status === "authenticated",
    staleTime: 30_000,
  });
}

/** O-02 — one business. `enabled` guards the "create" route where id is undefined. */
export function useReviewBusiness(businessId: string | undefined) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.reviewBusiness(businessId ?? "new"),
    queryFn: () => review.getBusiness(businessId as string),
    enabled: status === "authenticated" && !!businessId,
    staleTime: 30_000,
  });
}

export function useCreateBusiness() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: BusinessCreateInput) => review.createBusiness(input),
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: qk.reviewBusinesses });
      qc.setQueryData(qk.reviewBusiness(created.id), created);
    },
  });
}

export function useUpdateBusiness(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: BusinessUpdateInput) => review.updateBusiness(businessId, input),
    onSuccess: (updated) => {
      qc.setQueryData(qk.reviewBusiness(businessId), updated);
      qc.invalidateQueries({ queryKey: qk.reviewBusinesses });
    },
  });
}

export function useDeleteBusiness() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (businessId: string) => review.deleteBusiness(businessId),
    onSuccess: (_data, businessId) => {
      // Drop the whole business subtree; the list re-fetches.
      qc.removeQueries({ queryKey: qk.reviewBusiness(businessId) });
      qc.removeQueries({ queryKey: qk.reviewLocations(businessId) });
      qc.removeQueries({ queryKey: qk.reviewServiceOfferings(businessId) });
      qc.removeQueries({ queryKey: qk.reviewContext(businessId) });
      qc.invalidateQueries({ queryKey: qk.reviewBusinesses });
    },
  });
}

/* -------------------------------------------------------- branding images */
// Both images return the full updated `BusinessResponse` (same shape as
// create/update above) — no separate image-fetch endpoint exists, so the
// returned `logo_url`/`welcome_image_url` is used directly, never re-polled.

export function useUploadBusinessLogo(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => review.uploadBusinessLogo(businessId, file),
    onSuccess: (updated) => {
      qc.setQueryData(qk.reviewBusiness(businessId), updated);
      qc.invalidateQueries({ queryKey: qk.reviewBusinesses });
    },
  });
}

export function useDeleteBusinessLogo(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => review.deleteBusinessLogo(businessId),
    onSuccess: (updated) => {
      qc.setQueryData(qk.reviewBusiness(businessId), updated);
      qc.invalidateQueries({ queryKey: qk.reviewBusinesses });
    },
  });
}

export function useUploadBusinessWelcomeImage(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => review.uploadBusinessWelcomeImage(businessId, file),
    onSuccess: (updated) => {
      qc.setQueryData(qk.reviewBusiness(businessId), updated);
      qc.invalidateQueries({ queryKey: qk.reviewBusinesses });
    },
  });
}

export function useDeleteBusinessWelcomeImage(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => review.deleteBusinessWelcomeImage(businessId),
    onSuccess: (updated) => {
      qc.setQueryData(qk.reviewBusiness(businessId), updated);
      qc.invalidateQueries({ queryKey: qk.reviewBusinesses });
    },
  });
}
