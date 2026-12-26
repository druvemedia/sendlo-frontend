"use client";

import { useQueryClient } from "@tanstack/react-query";
import { startSession } from "@/services/session";
import type { TokenResponse } from "@/types/auth";

/** What every way of signing in ends with. Wait for it before going on: the tokens are saved by then. */
export function useStoreSession() {
  const queryClient = useQueryClient();
  // Recovery can start while signed in to another account: nothing cached for that one may be shown for this one.
  return (tokens: TokenResponse, remember = true) =>
    startSession(tokens, remember, () => queryClient.removeQueries());
}
