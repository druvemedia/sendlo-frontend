"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { qk } from "@/lib/queryKeys";
import { UpdateProfileInput } from "@/types/auth";

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProfileInput) => auth.updateProfile(input),
    onSuccess: (user) => qc.setQueryData(qk.me, user),
  });
}
