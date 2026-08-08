"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { useAuthStore } from "@/store/authStore";
import { tokenStorage } from "@/lib/tokenStorage";

/** Revokes every device, including this one — the backend logs the caller out too, so this
 * clears local auth state immediately on success rather than waiting for the next failed request
 * to discover the session is gone. */
export function useRevokeAllSessions() {
  const qc = useQueryClient();
  const clear = useAuthStore((s) => s.clear);
  return useMutation({
    mutationFn: auth.revokeAllSessions,
    onSuccess: () => {
      clear();
      tokenStorage.clear();
      qc.clear();
    },
  });
}
