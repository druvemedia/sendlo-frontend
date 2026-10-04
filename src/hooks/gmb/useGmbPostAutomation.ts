"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type { GmbPostAutomation, GmbPostAutomationMode } from "@/types/gmb";

/**
 * GMB-12H-2: recurring-series post auto-approval for one location. The response is the only source of
 * truth for whether automation applies — see `isPostAutomationOn` / `isPostConsentActive`.
 */
export function usePostAutomation(locationId: string | undefined, options: { enabled?: boolean } = {}) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbPostAutomation(locationId ?? ""),
    queryFn: () => gmb.getPostAutomation(locationId as string),
    enabled: status === "authenticated" && !!locationId && (options.enabled ?? true),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/**
 * Granting, revoking or changing the mode can make the server approve, withdraw or cancel posts and
 * schedules for this location. Nothing is guessed client-side: every cache that can hold those objects
 * is re-read from the server — the location's post list pages, every open post detail (schedules are
 * embedded in posts), the location's series list pages, and every series detail / occurrence page.
 */
export function refreshPostAutomationAffected(qc: QueryClient, locationId: string) {
  void qc.invalidateQueries({ queryKey: qk.gmbPostsAll(locationId) });
  void qc.invalidateQueries({ queryKey: ["gmb", "posts"] });
  void qc.invalidateQueries({ queryKey: qk.gmbPostSeriesAll(locationId) });
  void qc.invalidateQueries({ queryKey: ["gmb", "post-series"] });
}

function onServerState(qc: QueryClient, locationId: string) {
  return (state: GmbPostAutomation) => {
    // The server's own response — never the request — and no optimistic write before it arrives.
    qc.setQueryData(qk.gmbPostAutomation(locationId), state);
    refreshPostAutomationAffected(qc, locationId);
  };
}

/** After a failed mutation the server state may have moved on (another tab, a revoke, the kill switch):
 * re-read it so the card never keeps showing what this client assumed. */
function onFailure(qc: QueryClient, locationId: string) {
  return () => {
    void qc.invalidateQueries({ queryKey: qk.gmbPostAutomation(locationId) });
  };
}

export function useGrantPostConsent(locationId: string) {
  const qc = useQueryClient();
  return useMutation({
    /** `consentTextVersion` is always the response's own `current_post_consent_text_version`. */
    mutationFn: (consentTextVersion: string) => gmb.grantPostAutomationConsent(locationId, consentTextVersion),
    retry: false,
    onSuccess: onServerState(qc, locationId),
    onError: onFailure(qc, locationId),
  });
}

export function useRevokePostConsent(locationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => gmb.revokePostAutomationConsent(locationId),
    retry: false,
    onSuccess: onServerState(qc, locationId),
    onError: onFailure(qc, locationId),
  });
}

export function useSetPostMode(locationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (postMode: GmbPostAutomationMode) => gmb.setPostAutomationMode(locationId, postMode),
    retry: false,
    onSuccess: onServerState(qc, locationId),
    onError: onFailure(qc, locationId),
  });
}
