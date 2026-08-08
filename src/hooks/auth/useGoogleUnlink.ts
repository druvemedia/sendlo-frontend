"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { qk } from "@/lib/queryKeys";

export function useGoogleUnlink() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: auth.googleUnlink,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.me }),
  });
}
