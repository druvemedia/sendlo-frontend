"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { endSession } from "@/services/session";

/** Revokes every device, including this one — the backend logs the caller out too, so this
 * clears local auth state immediately on success rather than waiting for the next failed request
 * to discover the session is gone. */
export function useRevokeAllSessions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: auth.revokeAllSessions,
    onSuccess: () => {
      endSession();
      qc.clear();
    },
  });
}
