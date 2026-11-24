"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type { GmbAuditFix } from "@/types/gmb";

/** While a fix is moving (approved, sending, waiting for Google), its card refreshes on this interval. */
export const FIX_POLL_MS = 5_000;

/**
 * GMB-AUTOFIX-P2. The Action Center shows, per item, the latest fix from the location's history (newest first).
 * Creating, editing or approving a proposal never publishes anything by itself — only the backend's fix worker
 * does, after approval.
 */
export function useLocationFixes(locationId: string | undefined, enabled = true) {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbLocationFixes(locationId ?? ""),
    queryFn: () => gmb.listLocationFixes(locationId as string),
    enabled: enabled && authStatus === "authenticated" && !!locationId,
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 10_000,
    refetchInterval: (query) => ((query.state.data ?? []).some((f) => f.in_progress) ? FIX_POLL_MS : false),
  });
}

export function useFixQuota(locationId: string | undefined, enabled = true) {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbFixQuota(locationId ?? ""),
    queryFn: () => gmb.getFixQuota(locationId as string),
    enabled: enabled && authStatus === "authenticated" && !!locationId,
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  });
}

function useInvalidateFixes() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: qk.gmbFixesAll() });
    void qc.invalidateQueries({ queryKey: qk.gmbActionsAll() });
  };
}

export function useCreateFix() {
  const invalidate = useInvalidateFixes();
  return useMutation({
    retry: false,
    mutationFn: ({ actionId, source, text, idempotencyKey }: {
      actionId: string; source: "AI" | "OWNER"; text?: string; idempotencyKey?: string;
    }) => gmb.createFix(actionId, source === "OWNER" ? { source, text } : { source }, idempotencyKey),
    onSettled: invalidate,
  });
}

export function useEditFix() {
  const invalidate = useInvalidateFixes();
  return useMutation({
    retry: false,
    mutationFn: ({ fix, text }: { fix: GmbAuditFix; text: string }) =>
      gmb.editFix(fix.id, { text, expected_version: fix.version }),
    onSettled: invalidate,
  });
}

export function useRegenerateFix() {
  const invalidate = useInvalidateFixes();
  return useMutation({ retry: false, mutationFn: (fix: GmbAuditFix) => gmb.regenerateFix(fix.id), onSettled: invalidate });
}

export function useApproveFix() {
  const invalidate = useInvalidateFixes();
  return useMutation({
    retry: false,
    mutationFn: (fix: GmbAuditFix) =>
      gmb.approveFix(fix.id, {
        expected_version: fix.version,
        approved_value_hash: fix.proposed_value_hash ?? "",
        consent: true,
      }),
    onSettled: invalidate,
  });
}

type Decision = "reject" | "cancel" | "retry";

export function useFixDecision() {
  const invalidate = useInvalidateFixes();
  return useMutation({
    retry: false,
    mutationFn: ({ fix, decision }: { fix: GmbAuditFix; decision: Decision }) => {
      const input = { expected_version: fix.version };
      if (decision === "reject") return gmb.rejectFix(fix.id, input);
      if (decision === "cancel") return gmb.cancelFix(fix.id, input);
      return gmb.retryFix(fix.id, input);
    },
    onSettled: invalidate,
  });
}
