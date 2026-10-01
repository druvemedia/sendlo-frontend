"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type { GmbOwnerServiceInput, GmbOwnerServiceUpdateInput } from "@/types/gmb";

/**
 * GMB-11G: the merged Google + owner services view for one location. `options.enabled` (default `true`) lets
 * a not-yet-open consumer (e.g. the series form dialog) opt out of fetching — ANDed into the auth/location gate.
 */
export function useGmbServices(locationId: string | undefined, options: { enabled?: boolean } = {}) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbServices(locationId ?? ""),
    queryFn: () => gmb.getServices(locationId as string),
    enabled: status === "authenticated" && !!locationId && (options.enabled ?? true),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/** Every owner-service write changes the merged view (provenance, eligibility, counts) — refetch it. */
function useInvalidateServices(locationId: string) {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: qk.gmbServices(locationId) });
}

export function useCreateOwnerServices(locationId: string) {
  const invalidate = useInvalidateServices(locationId);
  return useMutation({
    mutationFn: (items: GmbOwnerServiceInput[]) => gmb.createOwnerServices(locationId, items),
    retry: false,
    onSuccess: invalidate,
  });
}

export function useUpdateOwnerService(locationId: string) {
  const invalidate = useInvalidateServices(locationId);
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: GmbOwnerServiceUpdateInput }) => gmb.updateOwnerService(id, input),
    retry: false,
    onSuccess: invalidate,
  });
}

export function useDeleteOwnerService(locationId: string) {
  const invalidate = useInvalidateServices(locationId);
  return useMutation({
    mutationFn: (id: string) => gmb.deleteOwnerService(id),
    retry: false,
    onSuccess: invalidate,
  });
}
