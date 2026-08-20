import { useAuthStore } from "@/store/authStore";
import { env } from "@/config/env";
import { ApiError } from "@/services/error";
import { TokenResponse } from "@/types/auth";
import { ApiEnvelope } from "@/types/envelope";
import { tokenStorage } from "@/lib/tokenStorage";

let inFlightRefresh: Promise<TokenResponse> | null = null;

async function requestRefresh(refreshToken: string): Promise<TokenResponse> {
  let res: Response;
  try {
    res = await fetch(`${env.authApiUrl}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
  } catch {
    // A network-level failure (offline, DNS hiccup, a request racing the page's own load right
    // after a hard refresh) is not proof the refresh token itself is invalid — status 0 is a
    // "retry later" signal, distinct from a real credential rejection below.
    throw new ApiError(0, "Network request failed", [], null);
  }

  let envelope: ApiEnvelope<TokenResponse>;
  try {
    envelope = await res.json();
  } catch {
    throw new ApiError(res.status, "Malformed server response", [], res.headers.get("X-Request-ID"));
  }

  if (!res.ok || !envelope.success || !envelope.data) {
    throw new ApiError(res.status, envelope.message, envelope.errors ?? [], res.headers.get("X-Request-ID"));
  }
  return envelope.data;
}

/** Only a genuine 4xx credential rejection means the refresh token itself is dead. A network
 * failure (status 0) or a backend hiccup (5xx/429) must never be treated the same way — those are
 * exactly the conditions most likely to hit right as a page reloads, and wiping a "remembered"
 * session over a transient blip is the bug, not a safety feature. */
export function isCredentialRejection(err: unknown): boolean {
  return err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 429;
}

/**
 * Ensures the access token is fresh, refreshing at most once even if called concurrently from
 * multiple in-flight requests (a module-level singleton mutex — NOT inside a React hook, so it
 * coordinates across every concurrent caller). Only clears the auth store on a genuine credential
 * rejection; a network/server failure re-throws without logging the user out, so a transient blip
 * during page load doesn't destroy a valid session — see docs/frontend-handbook/04-authentication-guide.md §4.7.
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
        // The backend rotates the refresh token on every successful call — persist the new one to
        // the same storage tier the old one came from, or the next page load re-sends the now-dead
        // pre-rotation token and gets rejected as reused (see refresh-logout investigation).
        tokenStorage.write(tokens.refresh_token, tokenStorage.wasRemembered());
        return tokens;
      })
      .catch((err) => {
        if (isCredentialRejection(err)) clear();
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
