"use client";

import { useMutation } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { ChangeEmailStartInput } from "@/types/auth";

export function useChangeEmailStart() {
  return useMutation({
    mutationFn: (input: ChangeEmailStartInput) => auth.changeEmailStart(input),
  });
}
