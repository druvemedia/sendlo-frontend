"use client";

import { useMutation } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { ForgotPasswordInput } from "@/types/auth";

export function useForgotPassword() {
  return useMutation({
    mutationFn: (input: ForgotPasswordInput) => auth.forgotPassword(input),
  });
}
