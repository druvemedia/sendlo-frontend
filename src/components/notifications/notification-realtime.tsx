"use client";

import { useNotificationRealtime } from "@/hooks/notification/useNotificationRealtime";

/** Renders nothing: keeps the tab's notification real-time connection (W2, off by default) for the signed-in user. */
export function NotificationRealtime() {
  useNotificationRealtime();
  return null;
}
