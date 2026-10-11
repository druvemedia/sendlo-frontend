"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type { GmbActionStatusInput, GmbActionView, GmbAuditAction } from "@/types/gmb";

export const ACTIONS_PAGE_SIZE = 10;

/**
 * GMB-AUDIT-5 Action Center. Actions are created by the audit worker after an audit finishes — reading them
 * never creates anything. Only the owner's status is mutable here; verification comes from later audits.
 */
export function useGmbActions(locationId: string | undefined, view: GmbActionView, page: number) {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbActions(locationId ?? "", view, page, ACTIONS_PAGE_SIZE),
    queryFn: () => gmb.listActions({ locationId, view, page, pageSize: ACTIONS_PAGE_SIZE }),
    enabled: authStatus === "authenticated" && !!locationId,
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 15_000,
    placeholderData: (previous) => previous,
  });
}

export function useGmbActionSummary(locationId: string | undefined) {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbActionSummary(locationId ?? ""),
    queryFn: () => gmb.getActionSummary(locationId),
    enabled: authStatus === "authenticated" && !!locationId,
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 15_000,
  });
}

/** Status change with the version the owner saw (a concurrent change -> 409 VERSION_CONFLICT, never lost). */
export function useUpdateActionStatus() {
  const qc = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: ({ action, input }: { action: GmbAuditAction; input: Omit<GmbActionStatusInput, "expected_version"> }) =>
      gmb.updateActionStatus(action.id, { ...input, expected_version: action.version }),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.gmbActionsAll() });
    },
  });
}
