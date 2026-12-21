"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/store/authStore";
import { tokenStorage } from "@/lib/tokenStorage";
import type { TokenResponse } from "@/types/auth";

/** What every way of signing in ends with. */
export function useStoreSession() {
  const setTokens = useAuthStore((s) => s.setTokens);
  const queryClient = useQueryClient();
  return (tokens: TokenResponse, remember = true) => {
    // Recovery can start while signed in to another account: nothing cached for that one may be shown for this one.
    queryClient.removeQueries();
    setTokens(tokens);
    tokenStorage.write(tokens.refresh_token, remember);
  };
}
