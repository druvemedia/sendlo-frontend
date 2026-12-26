import { create } from "zustand";

type Tokens = { access_token: string; refresh_token: string };

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  status: "idle" | "authenticated" | "unauthenticated";
  /** Renewing the session got no answer, and only the user may have it tried again (services/refresh.ts). */
  interrupted: boolean;
  /** Goes up whenever this tab signs in or out, never when a session's tokens are renewed. A request uses it to tell
   * that the session it was made in is over (services/interceptor.ts). */
  sessionNumber: number;
  /** Newer tokens of the current session. */
  setTokens: (tokens: Tokens) => void;
  /** The tokens of a new sign-in. */
  startSession: (tokens: Tokens) => void;
  clear: () => void;
}

/**
 * Kept deliberately dumb: no side effects (no storage reads/writes) inside the store itself —
 * persisting tokens and clearing the query cache on logout are the caller's job
 * (AuthProvider, useStoreSession, useLogout). See
 * docs/frontend-handbook/07-state-management.md §7.2.
 */
export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  refreshToken: null,
  status: "idle",
  interrupted: false,
  sessionNumber: 0,
  setTokens: ({ access_token, refresh_token }) =>
    set({ accessToken: access_token, refreshToken: refresh_token, status: "authenticated", interrupted: false }),
  startSession: ({ access_token, refresh_token }) =>
    set((s) => ({
      accessToken: access_token, refreshToken: refresh_token, status: "authenticated", interrupted: false,
      sessionNumber: s.sessionNumber + 1,
    })),
  clear: () =>
    set((s) => ({
      accessToken: null, refreshToken: null, status: "unauthenticated", interrupted: false,
      sessionNumber: s.sessionNumber + 1,
    })),
}));
