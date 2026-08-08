"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { instagram } from "@/api/instagram";
import { qk } from "@/lib/queryKeys";

export function useRefreshProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (accountId: string) => instagram.refreshProfile(accountId),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.instagramAccounts }),
  });
}
