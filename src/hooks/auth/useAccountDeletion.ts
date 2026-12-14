"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { qk } from "@/lib/queryKeys";
import type { InAppDeletionInput } from "@/types/accountDeletion";

/** Public wording for the deletion screen. A 404 means the feature is off — never retried, never shown as an error. */
export function useDeletionInfo(enabled = true) {
  return useQuery({
    queryKey: qk.accountDeletionInfo,
    queryFn: () => auth.getDeletionInfo(),
    enabled,
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 5 * 60_000,
  });
}

export function useRequestDeletionOtp() {
  return useMutation({ retry: false, mutationFn: () => auth.requestDeletionOtp() });
}

/** Never retried: a resend could only repeat the same credential. Session handling after success is the caller's. */
export function useCreateDeletionRequest() {
  return useMutation({ retry: false, mutationFn: (input: InAppDeletionInput) => auth.createDeletionRequest(input) });
}
