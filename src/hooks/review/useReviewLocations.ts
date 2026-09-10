"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { review } from "@/api/review";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type { LocationCreateInput, LocationUpdateInput } from "@/types/review";

/** O-03 — locations under a business. */
export function useReviewLocations(businessId: string | undefined) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.reviewLocations(businessId ?? ""),
    queryFn: () => review.listLocations(businessId as string),
    enabled: status === "authenticated" && !!businessId,
    staleTime: 30_000,
  });
}

export function useReviewLocation(locationId: string | undefined) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.reviewLocation(locationId ?? ""),
    queryFn: () => review.getLocation(locationId as string),
    enabled: status === "authenticated" && !!locationId,
    staleTime: 30_000,
  });
}

export function useCreateLocation(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LocationCreateInput) => review.createLocation(businessId, input),
    onSuccess: (created) => {
      qc.setQueryData(qk.reviewLocation(created.id), created);
      qc.invalidateQueries({ queryKey: qk.reviewLocations(businessId) });
    },
  });
}

export function useUpdateLocation(businessId: string, locationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LocationUpdateInput) => review.updateLocation(locationId, input),
    onSuccess: (updated) => {
      qc.setQueryData(qk.reviewLocation(locationId), updated);
      qc.invalidateQueries({ queryKey: qk.reviewLocations(businessId) });
    },
  });
}

export function useDeleteLocation(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (locationId: string) => review.deleteLocation(locationId),
    onSuccess: (_data, locationId) => {
      qc.removeQueries({ queryKey: qk.reviewLocation(locationId) });
      qc.removeQueries({ queryKey: qk.reviewCampaigns(locationId) });
      qc.invalidateQueries({ queryKey: qk.reviewLocations(businessId) });
    },
  });
}
