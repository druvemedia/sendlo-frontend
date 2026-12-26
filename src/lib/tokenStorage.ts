export const REFRESH_KEY = "sendlo_refresh_token";
const REMEMBER_KEY = "sendlo_remember";

/**
 * Web token persistence (Option A from docs/frontend-handbook/16-web-integration.md §16.1 —
 * client-held tokens; no backend-set cookie exists to lean on since this API is bearer-only).
 *
 * "Remember me" decides WHERE the refresh token survives: localStorage (across browser
 * restarts) if checked, sessionStorage (cleared when the tab closes) if not. The access token
 * itself is never persisted — it's short-lived (15 min) and re-derived from a silent refresh
 * on load, per the "store the access token in memory" rule of thumb in docs §01 §1.
 *
 * localStorage is shared by every tab, sessionStorage belongs to one: a token in there is this tab's own session, and
 * comes before one that another tab stored since. Change tokens through services/session.ts and services/refresh.ts,
 * which keep the tabs from overwriting each other.
 */
export const tokenStorage = {
  read(): string | null {
    if (typeof window === "undefined") return null;
    return sessionStorage.getItem(REFRESH_KEY) ?? localStorage.getItem(REFRESH_KEY);
  },
  write(refreshToken: string, remember: boolean) {
    if (typeof window === "undefined") return;
    if (remember) {
      localStorage.setItem(REFRESH_KEY, refreshToken);
      localStorage.setItem(REMEMBER_KEY, "1");
      sessionStorage.removeItem(REFRESH_KEY);
    } else {
      sessionStorage.setItem(REFRESH_KEY, refreshToken);
      localStorage.removeItem(REFRESH_KEY);
      localStorage.removeItem(REMEMBER_KEY);
    }
  },
  /** Whether the token `read` returns is in the storage all tabs share. */
  isShared(): boolean {
    return sessionStorage.getItem(REFRESH_KEY) === null;
  },
  /** Puts a newer token of the same session where the one `read` returns is. */
  replace(refreshToken: string) {
    (tokenStorage.isShared() ? localStorage : sessionStorage).setItem(REFRESH_KEY, refreshToken);
  },
  /** Removes the token `read` returns, not one another tab stored for itself. */
  clear() {
    if (typeof window === "undefined") return;
    if (!tokenStorage.isShared()) return sessionStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem(REMEMBER_KEY);
  },
};
