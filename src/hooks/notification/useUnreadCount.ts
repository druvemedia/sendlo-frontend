"use client";

import { useQuery } from "@tanstack/react-query";
import { notification } from "@/api/notification";
import { qk } from "@/lib/queryKeys";

// Polled every 30 s, always: it is the fallback for the real-time signal (W2, `useNotificationRealtime`, off by
// default), which only makes the refetch come sooner. A cheap, unread-count-only endpoint.
export function useUnreadCount() {
  return useQuery({
    queryKey: qk.notificationUnreadCount,
    queryFn: notification.getUnreadCount,
    refetchInterval: 30_000,
  });
}
