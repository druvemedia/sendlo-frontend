"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { instagram } from "@/api/instagram";

export function useSyncMedia(accountId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => instagram.syncMedia(accountId!),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["instagram", "media", accountId] }),
  });
}
