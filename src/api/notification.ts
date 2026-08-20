import { apiRequest } from "@/services/interceptor";
import { env } from "@/config/env";
import {
  InAppNotification,
  MarkAllReadResult,
  NotificationPreferences,
  NotificationPreferencesUpdateInput,
  UnreadCount,
} from "@/types/notification";

const BASE = env.notificationApiUrl;

export const notification = {
  // No `total` surfaced (the shared apiRequest client only returns envelope.data, not metadata) —
  // callers page via "got fewer than page_size back" instead of a real total count.
  list: (page: number, pageSize = 25) =>
    apiRequest<InAppNotification[]>(BASE, `/notifications?page=${page}&page_size=${pageSize}`),

  getUnreadCount: () => apiRequest<UnreadCount>(BASE, "/notifications/unread-count"),

  markRead: (id: string) => apiRequest<InAppNotification>(BASE, `/notifications/${id}/read`, { method: "POST" }),

  markAllRead: () => apiRequest<MarkAllReadResult>(BASE, "/notifications/read-all", { method: "POST" }),

  getPreferences: () => apiRequest<NotificationPreferences>(BASE, "/notifications/preferences"),

  updatePreferences: (input: NotificationPreferencesUpdateInput) =>
    apiRequest<NotificationPreferences>(BASE, "/notifications/preferences", { method: "PATCH", body: input }),
};
