"use client";

import { useQuery } from "@tanstack/react-query";
import { notification } from "@/api/notification";
import { qk } from "@/lib/queryKeys";

export function useNotificationPreferences() {
  return useQuery({
    queryKey: qk.notificationPreferences,
    queryFn: notification.getPreferences,
  });
}
