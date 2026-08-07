"use client";

import { useMutation } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { useAuthStore } from "@/store/authStore";
import { tokenStorage } from "@/lib/tokenStorage";
import { GoogleCallbackInput } from "@/types/auth";

export function useGoogleCallback() {
  const setTokens = useAuthStore((s) => s.setTokens);

  return useMutation({
    mutationFn: (input: GoogleCallbackInput) => auth.googleCallback(input),
    onSuccess: (tokens) => {
      setTokens(tokens);
      // Google sign-in has no "remember me" affordance — behaves like a remembered session.
      tokenStorage.write(tokens.refresh_token, true);
    },
  });
}
