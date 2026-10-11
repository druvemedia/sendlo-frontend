"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type { GmbAuditSchedule, GmbAuditScheduleInput } from "@/types/gmb";

/**
 * GMB-AUDIT-5 recurring audits. The schedule is a definition only — the audit worker queues each run; a run
 * then appears in the audit history like any other (labelled "Scheduled"). Every mutation response IS the full
 * schedule, so the location's cache entry is replaced directly, then history is refreshed (a pause/cancel may
 * have withdrawn a queued run).
 */
export function useGmbAuditScheduleOptions() {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbAuditScheduleOptions(),
    queryFn: () => gmb.getAuditScheduleOptions(),
    enabled: authStatus === "authenticated",
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 5 * 60_000,
  });
}

export function useGmbAuditSchedule(locationId: string | undefined) {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbAuditSchedule(locationId ?? ""),
    queryFn: () => gmb.getLocationAuditSchedule(locationId as string),
    enabled: authStatus === "authenticated" && !!locationId,
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  });
}

type Op =
  | { kind: "create"; input: GmbAuditScheduleInput }
  | { kind: "update"; schedule: GmbAuditSchedule; input: GmbAuditScheduleInput }
  | { kind: "pause" | "resume" | "cancel"; schedule: GmbAuditSchedule };

export function useAuditScheduleMutation(locationId: string) {
  const qc = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (op: Op): Promise<GmbAuditSchedule> => {
      switch (op.kind) {
        case "create":
          return gmb.createAuditSchedule(locationId, op.input);
        case "update":
          return gmb.updateAuditSchedule(op.schedule.id, { ...op.input, expected_version: op.schedule.version });
        case "pause":
          return gmb.pauseAuditSchedule(op.schedule.id);
        case "resume":
          return gmb.resumeAuditSchedule(op.schedule.id);
        case "cancel":
          return gmb.cancelAuditSchedule(op.schedule.id);
      }
    },
    onSuccess: (schedule) => {
      qc.setQueryData(qk.gmbAuditSchedule(locationId), schedule.status === "CANCELLED" ? null : schedule);
      void qc.invalidateQueries({ queryKey: qk.gmbAuditHistoryAll() });
    },
    onError: () => {
      void qc.invalidateQueries({ queryKey: qk.gmbAuditSchedule(locationId) });
    },
  });
}
