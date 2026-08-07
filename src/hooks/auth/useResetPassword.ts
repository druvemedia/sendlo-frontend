"use client";

import { useMutation } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { ResetPasswordInput } from "@/types/auth";

export function useResetPassword() {
  return useMutation({
    mutationFn: (input: ResetPasswordInput) => auth.resetPassword(input),
  });
}
