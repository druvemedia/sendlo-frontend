"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/store/auth.store";
import { refreshAccessToken } from "@/lib/api/refresh";
import { qk } from "@/lib/query-keys";
import { authService } from "@/services/auth.service";

// Wires the auth store to a proactive silent-refresh timer and rehydrates a
// session on load from the persisted refresh token. Guide §04 §9 Silent
// Refresh: refresh *before* expiry using `expires_in`, never hardcode 15min.
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const status = useAuthStore((s) => s.status);
  const accessToken = useAuthStore((s) => s.accessToken);
  const setStatus = useAuthStore((s) => s.setStatus);
  const setUser = useAuthStore((s) => s.setUser);
  const queryClient = useQueryClient();
  const rehydrating = useRef(false);

  // Store is created with `skipHydration: true` (see auth.store.ts) so the
  // server-rendered pass never touches localStorage. Trigger the real
  // rehydration here instead, once, client-side only.
  useEffect(() => {
    useAuthStore.persist.rehydrate();
  }, []);

  // On first load with a persisted refresh token but no in-memory access
  // token (e.g. a page reload), exchange it for a fresh pair, then fetch /me.
  useEffect(() => {
    if (!isHydrated || status !== "authenticating" || rehydrating.current) return;
    rehydrating.current = true;

    (async () => {
      const token = await refreshAccessToken();
      if (!token) {
        setStatus("unauthenticated");
        return;
      }
      try {
        const user = await authService.me();
        setUser(user);
        setStatus("authenticated");
        queryClient.invalidateQueries({ queryKey: qk.sessions });
      } catch {
        useAuthStore.getState().logout();
      }
    })();
  }, [isHydrated, status, setStatus, setUser, queryClient]);

  // Proactive refresh loop: re-arm on every access-token change, firing a
  // couple of minutes before the token's own `expires_in` lapses so a 401
  // never needs to hit a live query in normal operation.
  useEffect(() => {
    if (status !== "authenticated" || !accessToken) return;
    const expiresAt = decodeExpiry(accessToken);
    if (!expiresAt) return;

    const msUntilRefresh = Math.max(expiresAt - Date.now() - 2 * 60 * 1000, 5000);
    const timer = setTimeout(() => {
      refreshAccessToken();
    }, msUntilRefresh);
    return () => clearTimeout(timer);
  }, [status, accessToken]);

  return <>{children}</>;
}

function decodeExpiry(jwt: string): number | null {
  try {
    const payload = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}
