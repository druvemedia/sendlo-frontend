"use client";

import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { notification } from "@/api/notification";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";
import type { NotificationListQuery } from "@/types/notification";

/**
 * One page of the signed-in user's in-app notifications (the bell's dropdown and the `/notifications` inbox).
 * Every filter is part of the query key, so a new filter never shows another filter's rows. `enabled` lets the
 * dropdown fetch only while it is open. The backend scopes every row to the token's user; the cache is cleared on
 * sign-in, sign-out and session revocation, so another user's rows are never shown either.
 */
export function useNotificationList(query: NotificationListQuery, enabled = true) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.notificationList(query),
    queryFn: () => notification.listPage(query),
    enabled: enabled && status === "authenticated",
    staleTime: 15_000,
  });
}

/**
 * The unread count is polled (every 30 s, `useUnreadCount`); when it goes up, a notification has arrived, so any
 * list on screen is refreshed rather than waiting for its own staleness. Mounted once, by the bell.
 */
export function useRefreshListsWhenUnreadGrows(unreadCount: number | undefined) {
  const qc = useQueryClient();
  const previous = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (unreadCount === undefined) return;
    if (previous.current !== undefined && unreadCount > previous.current) {
      qc.invalidateQueries({ queryKey: qk.notificationLists });
    }
    previous.current = unreadCount;
  }, [unreadCount, qc]);
}
