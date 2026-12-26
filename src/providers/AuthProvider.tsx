"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/store/authStore";
import { tokenStorage } from "@/lib/tokenStorage";
import { ensureFreshAccessToken, isCredentialRejection } from "@/services/refresh";
import { endSession, watchOtherTabs } from "@/services/session";
import { auth } from "@/api/auth";
import { FullScreenSpinner } from "@/components/shared/full-screen-spinner";
import { SessionInterrupted } from "@/components/shared/session-interrupted";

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
        // One short retry, for a refresh that is known not to have reached the backend (offline just now, another
        // tab busy, 429). Without an answer it may have, and only the user may have it tried again.
        if (!isCredentialRejection(err) && !useAuthStore.getState().interrupted) {
          await new Promise((resolve) => setTimeout(resolve, 800));
          try {
            await ensureFreshAccessToken();
            return;
          } catch {}
        }
        useAuthStore.setState({ status: "unauthenticated" });
      }
    }

    attempt().finally(() => setReady(true));
  }, []);

  useEffect(() => {
    const stopWatching = watchOtherTabs();
    // However this tab came to be signed out (also from another tab): the next account must not see what was loaded.
    const unsubscribe = useAuthStore.subscribe((now, before) => {
      if (before.status === "authenticated" && now.status === "unauthenticated") queryClient.clear();
    });
    return () => {
      stopWatching();
      unsubscribe();
    };
  }, [queryClient]);

  async function logout() {
    try {
      await auth.logout();
    } catch {
      // best-effort — clear local state regardless, per docs §4.9 auto-logout triggers
    }
    endSession();
    queryClient.clear();
  }

  if (!ready) return <FullScreenSpinner />;

  return (
    <AuthContext.Provider value={{ logout }}>
      {children}
      <SessionInterrupted />
    </AuthContext.Provider>
  );
}
