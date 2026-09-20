"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type { GmbLocation } from "@/types/gmb";

/**
 * `GET /gmb/accounts/{id}/locations` is a LIVE Google discovery chain, rate-limited 10/60s (contract
 * §17). So, unlike the app-wide query defaults, this query never refetches by itself: not on window
 * focus, not on remount, not on an interval, and never retries a failure. The only fetches are the
 * first load for an account with nothing cached, and an explicit `refetch()` from a user action.
 */
export function useGmbLocations(accountId: string | undefined, options: { enabled?: boolean } = {}) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbLocations(accountId ?? ""),
    queryFn: () => gmb.listLocations(accountId as string),
    enabled: status === "authenticated" && !!accountId && (options.enabled ?? true),
    staleTime: Infinity,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: false,
    retry: false,
  });
}

/** Writes the server's returned location into the cached list. Deliberately NOT an invalidation —
 * that would refetch the live-Google discovery list and burn the discovery rate limit. */
function patchLocation(
  qc: ReturnType<typeof useQueryClient>,
  accountId: string,
  updated: GmbLocation,
) {
  qc.setQueryData(qk.gmbLocations(accountId), (prev: GmbLocation[] | undefined) =>
    prev ? prev.map((l) => (l.id === updated.id ? updated : l)) : prev,
  );
}

export function useEnableGmbLocation(accountId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (locationId: string) => gmb.enableLocation(locationId),
    retry: false,
    onSuccess: (updated) => patchLocation(qc, accountId, updated),
  });
}

export function useDisableGmbLocation(accountId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (locationId: string) => gmb.disableLocation(locationId),
    retry: false,
    onSuccess: (updated) => patchLocation(qc, accountId, updated),
  });
}
