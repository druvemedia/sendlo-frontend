import { useAuthStore } from "@/store/authStore";
import { env } from "@/config/env";
import { ApiError } from "@/services/error";
import { TokenResponse } from "@/types/auth";
import { ApiEnvelope } from "@/types/envelope";
import { forgetRefreshToken, markRefreshToken, refreshTokenState } from "@/lib/refreshMark";
import { TabLockError, withTabLock } from "@/lib/tabLock";
import { tokenStorage } from "@/lib/tokenStorage";
import { askCopies, followStorage, tellCopies } from "@/services/session";

/** Shorter than the time a tab may hold the lock (lib/tabLock.ts). */
const REQUEST_LIMIT_MS = 20_000;

let inFlightRefresh: Promise<TokenResponse> | null = null;

async function requestRefresh(refreshToken: string): Promise<TokenResponse> {
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(), REQUEST_LIMIT_MS);
  try {
    return await sendRefresh(refreshToken, limit.signal);
  } finally {
    clearTimeout(timer);
  }
}

async function sendRefresh(refreshToken: string, signal: AbortSignal): Promise<TokenResponse> {
  let res: Response;
  try {
    res = await fetch(`${env.authApiUrl}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      signal,
    });
  } catch {
    // A network-level failure (offline, DNS hiccup, a request racing the page's own load right
    // after a hard refresh) is not proof the refresh token itself is invalid — but the request may
    // have arrived all the same, see hasNoAnswer below.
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

/** The backend may have used the token up without us getting the new one: no answer, a server error (also from a proxy
 * that gave up waiting), or a success we couldn't read. A 4xx is an answer: nothing was renewed. */
function hasNoAnswer(err: unknown): boolean {
  return !(err instanceof ApiError) || err.status < 400 || err.status >= 500;
}

const signedOut = () => new ApiError(401, "Not authenticated", [], null);

/**
 * Renews the session, in one tab at a time (under the tab lock). What was true before the wait for the lock may not be
 * now, so everything is read again here:
 *
 * - the token sent is always the stored one, which another tab may have renewed meanwhile, never this tab's copy;
 * - signed out, or signed in to another account, in another tab: nothing is sent and this tab signs out;
 * - the token is marked before it is sent, and without an answer it stays marked: no tab sends it again, except on
 *   the user's own request (`resend`);
 * - the new token is saved before the lock is let go, and only if the session is still there by then.
 */
async function refreshUnderLock(resend: boolean): Promise<TokenResponse> {
  if (followStorage()) throw signedOut();
  let token = tokenStorage.read();
  if (!token || !useAuthStore.getState().refreshToken) throw signedOut();
  const shared = tokenStorage.isShared();

  let state = refreshTokenState(token, shared);
  if (state === "stale") {
    // This tab is a copy of one that renewed the session since, and didn't hear about it. Sending its token would end
    // the session for both.
    const found = await askCopies(token);
    token = tokenStorage.read();
    if (!found || !token) {
      tokenStorage.clear();
      useAuthStore.getState().clear();
      throw signedOut();
    }
    state = refreshTokenState(token, shared);
  }
  if (state === "in-doubt" && !resend) {
    useAuthStore.setState({ interrupted: true });
    throw new ApiError(0, "The session couldn't be confirmed", [], null);
  }
  if (navigator.onLine === false) throw new ApiError(0, "Network request failed", [], null); // not sent, so not marked

  markRefreshToken(token, true);
  let tokens: TokenResponse;
  try {
    tokens = await requestRefresh(token);
  } catch (err) {
    if (hasNoAnswer(err)) {
      if (!followStorage() && useAuthStore.getState().refreshToken) useAuthStore.setState({ interrupted: true });
      throw err;
    }
    if (!isCredentialRejection(err)) {
      markRefreshToken(token, false);
    } else {
      forgetRefreshToken(token);
      if (tokenStorage.read() === token) {
        tokenStorage.clear();
        if (!shared) tellCopies(token, "ended");
      }
      followStorage();
    }
    throw err;
  }

  if (tokenStorage.read() !== token || !useAuthStore.getState().refreshToken) {
    // Signed out or signed in again while waiting: these tokens belong to nobody here any more.
    if (shared) forgetRefreshToken(token);
    followStorage();
    throw signedOut();
  }
  // The backend rotates the refresh token on every successful call: from here on only the new one is any good.
  tokenStorage.replace(tokens.refresh_token);
  if (shared) {
    forgetRefreshToken(token);
  } else {
    markRefreshToken(tokens.refresh_token, false);
    tellCopies(tokens.refresh_token, "renewed");
  }
  useAuthStore.getState().setTokens(tokens);
  return tokens;
}

function refresh(resend = false): Promise<TokenResponse> {
  inFlightRefresh ??= withTabLock(() => refreshUnderLock(resend))
    .catch((err) => {
      throw err instanceof TabLockError ? new ApiError(0, err.message, [], null) : err; // nothing was sent
    })
    .finally(() => {
      inFlightRefresh = null;
    });
  return inFlightRefresh;
}

/** Only for the user's own "Try again" after a refresh that got no answer. If the backend did get the first one, it
 * takes this for a stolen token and ends the session: then the user has to sign in, as they would have without it. */
export async function resendRefresh(): Promise<void> {
  await inFlightRefresh?.catch(() => {});
  await refresh(true);
}

/**
 * Ensures the access token is fresh, refreshing at most once even if called concurrently from
 * multiple in-flight requests (a module-level singleton mutex — NOT inside a React hook, so it
 * coordinates across every concurrent caller; refreshUnderLock does the same across tabs). Only
 * clears the auth store on a genuine credential rejection; a network/server failure re-throws
 * without logging the user out, so a transient blip doesn't destroy a valid session — see docs/frontend-handbook/04-authentication-guide.md §4.7.
 */
export async function ensureFreshAccessToken(expiryBufferMs = 60_000): Promise<string> {
  const { accessToken, refreshToken } = useAuthStore.getState();
  if (!refreshToken) throw new ApiError(401, "Not authenticated", [], null);

  if (accessToken && !isExpiringSoon(accessToken, expiryBufferMs)) {
    return accessToken;
  }

  const tokens = await refresh();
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
