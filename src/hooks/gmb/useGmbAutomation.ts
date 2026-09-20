"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type { GmbAutomationSettingsInput } from "@/types/gmb";

/** Never returns null — the server creates the default row on first read. No automatic retry and no
 * focus refetch (the form holds unsaved edits). */
export function useGmbAutomation(locationId: string | undefined) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbAutomation(locationId ?? ""),
    queryFn: () => gmb.getAutomationSettings(locationId as string),
    enabled: status === "authenticated" && !!locationId,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/**
 * Full-replacement save (contract §5). The input type is the complete settings object, never
 * `Partial<>`. The server's response (with defaults resolved) is written into THIS location's
 * automation cache entry only — the business context and the discovery list are left alone.
 */
export function useSaveGmbAutomation(locationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: GmbAutomationSettingsInput) => gmb.updateAutomationSettings(locationId, input),
    retry: false,
    onSuccess: (saved) => {
      qc.setQueryData(qk.gmbAutomation(locationId), saved);
    },
  });
}
