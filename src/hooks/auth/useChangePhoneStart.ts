"use client";

import { useMutation } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { ChangePhoneStartInput } from "@/types/auth";

export function useChangePhoneStart() {
  return useMutation({
    mutationFn: (input: ChangePhoneStartInput) => auth.changePhoneStart(input),
  });
}
