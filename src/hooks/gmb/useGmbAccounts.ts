"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";
import { qk } from "@/lib/queryKeys";
import { gmbAccountsRetryDelay, retryTransientGmbAccountsRead } from "@/lib/gmbReadRetry";
import { useAuthStore } from "@/store/authStore";
import type { GmbAccount } from "@/types/gmb";

export function useGmbAccounts() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.gmbAccounts,
    queryFn: gmb.listAccounts,
    enabled: status === "authenticated",
    staleTime: 30_000,
    // No focus refetch, like every other GMB query. GMB-RECOVERY-1: up to two retries, but only for a
    // transient gateway/network failure (see `lib/gmbReadRetry.ts`); any other error is shown at once.
    refetchOnWindowFocus: false,
    retry: retryTransientGmbAccountsRead,
    retryDelay: gmbAccountsRetryDelay,
  });
}

/** Disconnected accounts are flagged (`connected: false`), not deleted (contract §6). The disconnect
 * response has no body (`data: null`), so the cached account is flagged from the REQUESTED account id —
 * the response is never read — and the list is then refetched for the server's own answer. Cached
 * locations for the account are dropped (not refetched: re-discovery is live-Google and rate-limited). */
export function useDisconnectGmbAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (accountId: string) => gmb.disconnectAccount(accountId),
    retry: false,
    onSuccess: (_data, accountId) => {
      qc.setQueryData<GmbAccount[]>(qk.gmbAccounts, (prev) =>
        Array.isArray(prev) ? prev.map((a) => (a.id === accountId ? { ...a, connected: false } : a)) : prev,
      );
      qc.removeQueries({ queryKey: qk.gmbLocations(accountId) });
      qc.invalidateQueries({ queryKey: qk.gmbAccounts });
    },
  });
}
