"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/store/authStore";
import { tokenStorage } from "@/lib/tokenStorage";
import { ensureFreshAccessToken, isCredentialRejection } from "@/services/refresh";
import { auth } from "@/api/auth";
import { FullScreenSpinner } from "@/components/shared/full-screen-spinner";

interface AuthContextValue {
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

/**
 * The one piece of app-wide "framework glue" (docs §2.4): on mount, reads a persisted refresh
 * token and attempts a silent refresh + hydrates authStore; exposes an imperative logout() that
 * clears authStore, persisted storage, and the React Query cache together (docs §4.9).
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const clear = useAuthStore((s) => s.clear);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const persisted = tokenStorage.read();
    if (!persisted) {
      useAuthStore.setState({ status: "unauthenticated" });
      setReady(true);
      return;
    }
    useAuthStore.setState({ refreshToken: persisted });

    async function attempt() {
      try {
        await ensureFreshAccessToken();
      } catch (err) {
        if (isCredentialRejection(err)) {
          tokenStorage.clear();
          useAuthStore.setState({ status: "unauthenticated" });
          return;
        }
        // A network/server hiccup, not a rejected token — very common right as a hard refresh
        // fires this alongside every other page-load request, all competing for connections. One
        // short retry recovers almost every real case instead of bouncing a valid session to the
        // login screen over a transient race.
        await new Promise((resolve) => setTimeout(resolve, 800));
        try {
          await ensureFreshAccessToken();
        } catch (err2) {
          if (isCredentialRejection(err2)) tokenStorage.clear();
          useAuthStore.setState({ status: "unauthenticated" });
        }
      }
    }

    attempt().finally(() => setReady(true));
  }, []);

  async function logout() {
    try {
      await auth.logout();
    } catch {
      // best-effort — clear local state regardless, per docs §4.9 auto-logout triggers
    }
    clear();
    tokenStorage.clear();
    queryClient.clear();
  }

  if (!ready) return <FullScreenSpinner />;

  return <AuthContext.Provider value={{ logout }}>{children}</AuthContext.Provider>;
}
