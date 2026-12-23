"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { notification } from "@/api/notification";
import { env } from "@/config/env";
import { NotificationRealtimeClient, realtimeStreamUrl } from "@/lib/notificationRealtime";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";

/** localStorage key a Playwright test sets to "on" (only in a build with NEXT_PUBLIC_E2E_FLAG_OVERRIDES=1). */
export const E2E_REALTIME_OVERRIDE_KEY = "sendlo_e2e_notifications_realtime";

/** Several signals in a burst (e.g. `ready` then an event) end in one refetch. */
export const SIGNAL_COALESCE_MS = 150;

/** The website switch (NEXT_PUBLIC_NOTIFICATIONS_REALTIME_ENABLED), off by default. */
export function notificationsRealtimeEnabled(): boolean {
  if (env.notificationsRealtimeEnabled) return true;
  if (!env.e2eFlagOverrides || typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(E2E_REALTIME_OVERRIDE_KEY) === "on";
  } catch {
    return false;
  }
}

/**
 * Who the access token belongs to (`sub`), only to notice a different user; never trusted for anything else (the
 * backend checks the token). `null` when absent or unreadable.
 */
export function tokenSubject(token: string | null): string | null {
  const payload = token?.split(".")[1];
  if (!payload) return null;
  try {
    const claims = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof claims?.sub === "string" ? claims.sub : null;
  } catch {
    return null;
  }
}

/**
 * W2: one real-time connection per signed-in tab (`NotificationRealtimeClient`), mounted once by the protected
 * layout. Every signal refetches the unread count and any notification list in the cache; nothing is taken from the
 * message itself. Sign-out (or a different user) stops the client, which closes its socket and timers; the 30 s
 * unread-count poll (`useUnreadCount`) runs throughout as the fallback.
 */
export function useNotificationRealtime() {
  const qc = useQueryClient();
  const status = useAuthStore((s) => s.status);
  const subject = useAuthStore((s) => tokenSubject(s.accessToken));
  const enabled = notificationsRealtimeEnabled();
  const session = enabled && status === "authenticated" ? `user:${subject ?? "unknown"}` : null;

  useEffect(() => {
    if (!session) return;
    let pending: ReturnType<typeof setTimeout> | null = null;
    const refetch = () => {
      if (pending) return;
      pending = setTimeout(() => {
        pending = null;
        void qc.invalidateQueries({ queryKey: qk.notificationUnreadCount });
        void qc.invalidateQueries({ queryKey: qk.notificationLists });
      }, SIGNAL_COALESCE_MS);
    };
    const client = new NotificationRealtimeClient({
      fetchTicket: notification.getRealtimeTicket,
      streamUrl: realtimeStreamUrl(env.notificationApiUrl, window.location.origin),
      onSignal: refetch,
    });
    client.start();
    return () => {
      client.stop();
      if (pending) clearTimeout(pending);
    };
  }, [session, qc]);
}
