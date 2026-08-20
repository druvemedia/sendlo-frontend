"use client";

import { useQuery } from "@tanstack/react-query";
import { notification } from "@/api/notification";
import { qk } from "@/lib/queryKeys";

// No push/websocket delivery for this yet (backend is polling-only for the in-app feed) — 30s is a
// cheap, unread-count-only endpoint, so a fairly tight interval is safe.
export function useUnreadCount() {
  return useQuery({
    queryKey: qk.notificationUnreadCount,
    queryFn: notification.getUnreadCount,
    refetchInterval: 30_000,
  });
}
