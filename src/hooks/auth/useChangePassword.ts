"use client";

import { useMutation } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { ChangePasswordInput } from "@/types/auth";

export function useChangePassword() {
  return useMutation({
    mutationFn: (input: ChangePasswordInput) => auth.changePassword(input),
  });
}
