/**
 * What this browser knows about sending a session's refresh token. The backend ends a session whose refresh token comes
 * in twice, so a token is marked BEFORE it is sent: when the answer never arrives (connection lost, page reloaded, tab
 * closed), no tab sends it again by itself.
 *
 * One localStorage entry per session, also for a session that isn't remembered: duplicating a tab copies its
 * sessionStorage, tokens included, and only something shared can tell the copy that its token was used. The entry holds
 * a fingerprint, never the token.
 */

const PREFIX = "sendlo_refresh_state:";
/** As long as a refresh token lasts at most; later the entry is of no use. */
const KEEP_MS = 31 * 24 * 60 * 60 * 1000;

interface Mark {
  /** Fingerprint of the session's newest refresh token. */
  token: string;
  /** It was sent, and no answer has settled what happened. */
  sent: boolean;
  at: number;
}

/** The session a refresh token belongs to (its `sid` claim); null for one that can't be read. */
export function sessionId(token: string): string | null {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload.sid === "string" ? payload.sid : null;
  } catch {
    return null;
  }
}

export function isSameSession(a: string, b: string): boolean {
  return a === b || (sessionId(a) !== null && sessionId(a) === sessionId(b));
}

/** 53 bits (cyrb53) of a string with a 256-bit signature in it: enough to recognise it, useless to rebuild it. */
function fingerprint(token: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < token.length; i++) {
    const c = token.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const keyOf = (token: string) => PREFIX + (sessionId(token) ?? "unknown");

function readMark(key: string): Mark | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as Mark | null;
  } catch {
    return null;
  }
}

/**
 * - `ready`: it may be sent.
 * - `in-doubt`: it was sent and the answer never arrived. The backend may have used it up.
 * - `stale`: another tab got a newer one (only for a copy in sessionStorage; localStorage always has the newest).
 */
export function refreshTokenState(token: string, shared: boolean): "ready" | "in-doubt" | "stale" {
  const mark = readMark(keyOf(token));
  if (!mark) return "ready";
  if (mark.token !== fingerprint(token)) return shared ? "ready" : "stale";
  return mark.sent ? "in-doubt" : "ready";
}

export function markRefreshToken(token: string, sent: boolean): void {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(PREFIX) && !((readMark(key)?.at ?? 0) > Date.now() - KEEP_MS)) localStorage.removeItem(key);
  }
  localStorage.setItem(keyOf(token), JSON.stringify({ token: fingerprint(token), sent, at: Date.now() } satisfies Mark));
}

/** Only when no tab can still hold the token: it was in localStorage, or the backend refused it, which ends the session.
 * A token from sessionStorage may live on in a duplicated tab, and without its mark that tab would send it again. */
export function forgetRefreshToken(token: string): void {
  localStorage.removeItem(keyOf(token));
}
