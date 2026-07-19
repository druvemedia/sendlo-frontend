import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { User, TokenResponse } from "@/types/auth";

type AuthStatus = "idle" | "authenticating" | "authenticated" | "unauthenticated";

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: User | null;
  status: AuthStatus;
  isHydrated: boolean;
  setTokens: (tokens: Pick<TokenResponse, "access_token" | "refresh_token">) => void;
  setUser: (user: User) => void;
  setStatus: (status: AuthStatus) => void;
  logout: () => void;
}

// The store itself is dumb (state + setters only) — side effects like calling
// POST /auth/logout or redirecting live in the hook/interceptor that calls
// logout(), per the backend guide's recommended architecture (§04 Frontend
// Architecture Guide, §2.1).
//
// This backend issues bearer tokens only (no cookie-based session), so there is
// no httpOnly cookie to lean on. The access token is kept in memory only
// (never persisted); the refresh token is persisted to localStorage so a page
// reload doesn't force a fresh login. That's a deliberate tradeoff given the
// backend's constraints, not an ideal posture — a future backend change to
// issue the refresh token as an httpOnly cookie would remove the need for this.
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      status: "idle",
      isHydrated: false,
      setTokens: ({ access_token, refresh_token }) =>
        set({ accessToken: access_token, refreshToken: refresh_token, status: "authenticated" }),
      setUser: (user) => set({ user }),
      setStatus: (status) => set({ status }),
      logout: () =>
        set({ accessToken: null, refreshToken: null, user: null, status: "unauthenticated" }),
    }),
    {
      name: "sendlo-auth",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ refreshToken: state.refreshToken, user: state.user }),
      // Next.js SSR-renders every "use client" component that reaches the
      // server, including this store's module — and on the server there is no
      // `localStorage`, so an eager rehydrate-on-create races the `const
      // useAuthStore = create(...)` assignment and throws a TDZ
      // ReferenceError, silently killing hydration (isHydrated stuck false
      // forever → ProtectedRoute's loading spinner never resolves). Skipping
      // hydration here and triggering it explicitly client-side (see
      // AuthProvider's rehydrate() call) avoids the SSR race entirely.
      skipHydration: true,
      onRehydrateStorage: () => (state) => {
        useAuthStore.setState({
          isHydrated: true,
          status: state?.refreshToken ? "authenticating" : "unauthenticated",
        });
      },
    }
  )
);
