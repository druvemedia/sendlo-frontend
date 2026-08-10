"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { qk } from "@/lib/queryKeys";

export function useUploadAvatar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => auth.uploadAvatar(file),
    onSuccess: (user) => qc.setQueryData(qk.me, user),
  });
}
