import axios from "axios";
import { AUTH_API_URL } from "@/config/env";
import { useAuthStore } from "@/store/auth.store";
import type { ApiEnvelope } from "@/lib/api/envelope";
import type { TokenResponse } from "@/types/auth";

// Single-flight refresh mutex shared by every service client's 401 handler and
// by the proactive silent-refresh timer in AuthProvider. Refresh tokens are
// single-use and rotate server-side — firing two concurrent /refresh calls for
// the same session gets the loser's (already-superseded) token treated as
// reuse, which revokes the session and logs out the winner too. See backend
// guide §01 §6.1. Uses a bare axios call (not the intercepted client) to avoid
// recursively triggering its own 401 handler.
let inFlight: Promise<string | null> | null = null;

export async function refreshAccessToken(): Promise<string | null> {
  inFlight ??= doRefresh().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function doRefresh(): Promise<string | null> {
  const refreshToken = useAuthStore.getState().refreshToken;
  if (!refreshToken) return null;

  try {
    const { data } = await axios.post<ApiEnvelope<TokenResponse>>(
      `${AUTH_API_URL}/auth/refresh`,
      { refresh_token: refreshToken }
    );
    if (!data.data) throw new Error("Empty refresh response");
    useAuthStore.getState().setTokens(data.data);
    return data.data.access_token;
  } catch {
    // Any failure here (expired, revoked, or reuse-detected) is terminal —
    // guide §01 §6: clear tokens and force a fresh login, never retry.
    useAuthStore.getState().logout();
    return null;
  }
}
