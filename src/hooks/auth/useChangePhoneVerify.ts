"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { qk } from "@/lib/queryKeys";
import { VerifyCodeInput } from "@/types/auth";

export function useChangePhoneVerify() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: VerifyCodeInput) => auth.changePhoneVerify(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.me }),
  });
}
