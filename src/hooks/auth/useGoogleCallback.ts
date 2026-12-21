"use client";

import { useMutation } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { useStoreSession } from "@/hooks/auth/useStoreSession";
import { GoogleCallbackInput } from "@/types/auth";

export function useGoogleCallback() {
  const storeSession = useStoreSession();

  return useMutation({
    mutationFn: (input: GoogleCallbackInput) => auth.googleCallback(input),
    // Google sign-in has no "remember me" affordance — behaves like a remembered session.
    onSuccess: (tokens) => storeSession(tokens),
  });
}
