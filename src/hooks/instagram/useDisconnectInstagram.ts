"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { instagram } from "@/api/instagram";
import { qk } from "@/lib/queryKeys";

export function useDisconnectInstagram() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (accountId: string) => instagram.disconnect(accountId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.instagramStatus });
      qc.invalidateQueries({ queryKey: qk.instagramAccounts });
    },
  });
}
