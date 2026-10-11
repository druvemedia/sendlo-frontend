"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { qk } from "@/lib/queryKeys";
import { auditPollInterval, isAuditActive, rememberAudit } from "@/lib/gmbAudit";
import { ApiError } from "@/services/error";
import { useAuthStore } from "@/store/authStore";
import type { GmbAudit, GmbAuditStatus } from "@/types/gmb";

/**
 * One audit, polled while the backend reports an active status (QUEUED → COLLECTING → ANALYZING →
 * AI_ANALYZING) and never after it is terminal. A failed poll keeps the last good audit on screen and backs
 * off; a 404 (unknown, or another user's audit) or 401 stops polling for good. No retries or focus refetches
 * of its own — the interval is the only automatic re-read.
 */
export function useGmbAudit(auditId: string | undefined) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbAudit(auditId ?? ""),
    queryFn: () => gmb.getAudit(auditId as string),
    enabled: status === "authenticated" && !!auditId,
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: (query) => (isAuditActive(query.state.data) ? 0 : Infinity),
    refetchInterval: (query) => {
      const err = query.state.error;
      if (err instanceof ApiError && (err.status === 404 || err.status === 401)) return false;
      return auditPollInterval(query.state.data, query.state.status === "error");
    },
  });
}

/** Findings for a FINISHED audit, filtered server-side. Not fetched while the audit is still running. */
export function useGmbAuditFindings(
  auditId: string | undefined,
  filter: { domain?: string; outcome?: string },
  options: { enabled?: boolean } = {},
) {
  const status = useAuthStore((s) => s.status);
  const domain = filter.domain ?? "";
  const outcome = filter.outcome ?? "";
  return useQuery({
    queryKey: qk.gmbAuditFindings(auditId ?? "", domain, outcome),
    queryFn: () => gmb.getAuditFindings(auditId as string, { domain: domain || undefined, outcome: outcome || undefined }),
    enabled: status === "authenticated" && !!auditId && (options.enabled ?? true),
    retry: false,
    refetchOnWindowFocus: false,
    // Findings are written once at completion and never edited.
    staleTime: Infinity,
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[2] === auditId ? previous : undefined),
  });
}

/** `POST /gmb/audits`. Never retried automatically (rate-limited 5/min). The returned audit — new, or the
 * already-running one (`created: false`) — is seeded into its own cache entry so polling starts from it. */
export function useCreateGmbAudit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (locationId: string) => gmb.createAudit(locationId),
    retry: false,
    onSuccess: (result) => {
      const audit: GmbAudit = { ...result };
      delete (audit as Partial<typeof result>).created;
      qc.setQueryData<GmbAudit>(qk.gmbAudit(audit.id), audit);
      rememberAudit(audit.location_id, audit.id);
      void qc.invalidateQueries({ queryKey: qk.gmbAuditHistoryAll() });
    },
  });
}

export const AUDIT_HISTORY_PAGE_SIZE = 10;

/**
 * GMB-AUDIT-4: one page of the caller's audit history for a location (newest first). Server-side ownership;
 * kept briefly fresh so a just-finished audit appears, with no automatic polling of its own.
 */
export function useGmbAuditHistory(locationId: string | undefined, page: number, status: GmbAuditStatus | undefined) {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbAuditHistory(locationId ?? "", status ?? "", page, AUDIT_HISTORY_PAGE_SIZE),
    queryFn: () => gmb.listAudits({ locationId, status, page, pageSize: AUDIT_HISTORY_PAGE_SIZE }),
    enabled: authStatus === "authenticated" && !!locationId,
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 15_000,
    placeholderData: (previous) => previous,
  });
}

/** `sendlo-gmb-audit-YYYY-MM-DD.pdf` from the audit's own date — never an internal id. */
export function auditReportFilename(dateIso: string | null | undefined): string {
  const day = dateIso && !Number.isNaN(Date.parse(dateIso)) ? new Date(dateIso).toISOString().slice(0, 10) : "report";
  return `sendlo-gmb-audit-${day}.pdf`;
}

/**
 * GMB-AUDIT-4: fetch the PDF (auth header + 401 handling via the shared client) and hand it to the browser as
 * a download. The object URL is revoked right after the click; nothing is cached or stored client-side.
 */
export function useDownloadAuditReport() {
  return useMutation({
    mutationFn: async ({ auditId, date }: { auditId: string; date: string | null | undefined }) => {
      const blob = await gmb.downloadAuditReport(auditId);
      const url = URL.createObjectURL(blob);
      try {
        const a = document.createElement("a");
        a.href = url;
        a.download = auditReportFilename(date);
        a.rel = "noopener";
        document.body.appendChild(a);
        a.click();
        a.remove();
      } finally {
        setTimeout(() => URL.revokeObjectURL?.(url), 0);
      }
    },
    retry: false,
  });
}
