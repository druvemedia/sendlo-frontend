"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type { GmbBusinessContextInput } from "@/types/gmb";

/**
 * `data === null` (a 200 with nothing saved yet) is a valid empty state, not an error. No automatic
 * retry, and no refetch on window focus: the form holds unsaved edits and a background refetch must
 * never be able to disturb them.
 *
 * GMB-10H-3: `options.enabled` (default `true`) lets an always-mounted-but-not-yet-open consumer (e.g.
 * `PostScheduleDialog`, mounted alongside its trigger button so its close animation has something to
 * animate) opt OUT of fetching until it's actually needed — ANDed into the existing auth/location gate,
 * never loosening it.
 */
export function useGmbContext(locationId: string | undefined, options: { enabled?: boolean } = {}) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbContext(locationId ?? ""),
    queryFn: () => gmb.getBusinessContext(locationId as string),
    enabled: status === "authenticated" && !!locationId && (options.enabled ?? true),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/**
 * Partial-merge save (contract §5). The server's returned context is written straight into THIS
 * location's context cache entry — nothing else is touched: not the automation settings (a separate
 * resource with different PUT semantics) and not the location discovery list (live-Google, rate-limited).
 */
export function useSaveGmbContext(locationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: GmbBusinessContextInput) => gmb.updateBusinessContext(locationId, input),
    retry: false,
    onSuccess: (saved) => {
      qc.setQueryData(qk.gmbContext(locationId), saved);
    },
  });
}
