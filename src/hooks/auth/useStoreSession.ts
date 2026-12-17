"use client";

import { useAuthStore } from "@/store/authStore";
import { tokenStorage } from "@/lib/tokenStorage";
import type { TokenResponse } from "@/types/auth";

/** What every way of signing in ends with. */
export function useStoreSession() {
  const setTokens = useAuthStore((s) => s.setTokens);
  return (tokens: TokenResponse, remember = true) => {
    setTokens(tokens);
    tokenStorage.write(tokens.refresh_token, remember);
  };
}
