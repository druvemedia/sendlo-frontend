import { useAuthStore } from "@/store/authStore";
import { env } from "@/config/env";
import { ApiError } from "@/services/error";
import { TokenResponse } from "@/types/auth";
import { ApiEnvelope } from "@/types/envelope";

let inFlightRefresh: Promise<TokenResponse> | null = null;

async function requestRefresh(refreshToken: string): Promise<TokenResponse> {
  const res = await fetch(`${env.authApiUrl}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  const envelope: ApiEnvelope<TokenResponse> = await res.json();
  if (!res.ok || !envelope.success || !envelope.data) {
    throw new ApiError(res.status, envelope.message, envelope.errors ?? [], res.headers.get("X-Request-ID"));
  }
  return envelope.data;
}

/**
 * Ensures the access token is fresh, refreshing at most once even if called concurrently from
 * multiple in-flight requests (a module-level singleton mutex — NOT inside a React hook, so it
 * coordinates across every concurrent caller). On any failure, clears the auth store (hard
 * logout) and re-throws — callers let this propagate to AuthProvider, which redirects to login.
 * See docs/frontend-handbook/04-authentication-guide.md §4.7.
 */
export async function ensureFreshAccessToken(expiryBufferMs = 60_000): Promise<string> {
  const { accessToken, refreshToken, setTokens, clear } = useAuthStore.getState();
  if (!refreshToken) throw new ApiError(401, "Not authenticated", [], null);

  if (accessToken && !isExpiringSoon(accessToken, expiryBufferMs)) {
    return accessToken;
  }

  if (!inFlightRefresh) {
    inFlightRefresh = requestRefresh(refreshToken)
      .then((tokens) => {
        setTokens(tokens);
        return tokens;
      })
      .catch((err) => {
        clear();
        throw err;
      })
      .finally(() => {
        inFlightRefresh = null;
      });
  }

  const tokens = await inFlightRefresh;
  return tokens.access_token;
}

function isExpiringSoon(jwt: string, bufferMs: number): boolean {
  try {
    const [, payloadB64] = jwt.split(".");
    const payload = JSON.parse(atob(payloadB64.replace(/-/g, "+").replace(/_/g, "/")));
    return payload.exp * 1000 - Date.now() < bufferMs;
  } catch {
    return true; // unparsable token — treat as expiring, force a refresh attempt
  }
}
