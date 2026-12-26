import { create } from "zustand";

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  status: "idle" | "authenticated" | "unauthenticated";
  /** Renewing the session got no answer, and only the user may have it tried again (services/refresh.ts). */
  interrupted: boolean;
  setTokens: (tokens: { access_token: string; refresh_token: string }) => void;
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
  setTokens: ({ access_token, refresh_token }) =>
    set({ accessToken: access_token, refreshToken: refresh_token, status: "authenticated", interrupted: false }),
  clear: () => set({ accessToken: null, refreshToken: null, status: "unauthenticated", interrupted: false }),
}));
