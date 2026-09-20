"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";

export function useGmbAccounts() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbAccounts,
    queryFn: gmb.listAccounts,
    enabled: status === "authenticated",
    staleTime: 30_000,
    // No automatic retry and no focus refetch, like every other GMB query: reads happen on load or by hand.
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/** Disconnected accounts are flagged (`connected: false`), not deleted (contract §6) — the response
 * is written straight into the list cache so the UI reflects the server's answer. Cached locations
 * for the account are dropped (not refetched: re-discovery is live-Google and rate-limited). */
export function useDisconnectGmbAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (accountId: string) => gmb.disconnectAccount(accountId),
    retry: false,
    onSuccess: (updated, accountId) => {
      qc.setQueryData(qk.gmbAccounts, (prev: unknown) =>
        Array.isArray(prev) ? prev.map((a) => (a.id === updated.id ? updated : a)) : prev,
      );
      qc.removeQueries({ queryKey: qk.gmbLocations(accountId) });
      qc.invalidateQueries({ queryKey: qk.gmbAccounts });
    },
  });
}
