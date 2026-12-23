import { apiRequest, apiRequestWithMeta } from "@/services/interceptor";
import { env } from "@/config/env";
import {
  InAppNotification,
  MarkAllReadResult,
  NotificationListQuery,
  NotificationPage,
  NotificationPreferences,
  NotificationPreferencesUpdateInput,
  NotificationRealtimeTicket,
  UnreadCount,
} from "@/types/notification";

const BASE = env.notificationApiUrl;

/** `GET /notifications` path. A filter is sent only when set (an older backend ignores unknown parameters). */
export function notificationListPath({ page, pageSize, category, unreadOnly }: NotificationListQuery): string {
  const sp = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
  if (category) sp.append("category", category);
  if (unreadOnly) sp.set("unread_only", "true");
  return `/notifications?${sp.toString()}`;
}

export const notification = {
  /** One page and the backend's `total` for the same filters (from the envelope's `metadata`). */
  listPage: async (query: NotificationListQuery): Promise<NotificationPage> => {
    const { data, metadata } = await apiRequestWithMeta<InAppNotification[]>(BASE, notificationListPath(query));
    const items = Array.isArray(data) ? data : [];
    return { items, total: typeof metadata?.total === "number" ? metadata.total : items.length };
  },

  getUnreadCount: () => apiRequest<UnreadCount>(BASE, "/notifications/unread-count"),

  markRead: (id: string) =>
    apiRequest<InAppNotification>(BASE, `/notifications/${encodeURIComponent(id)}/read`, { method: "POST" }),

  markAllRead: () => apiRequest<MarkAllReadResult>(BASE, "/notifications/read-all", { method: "POST" }),

  /** A single-use WebSocket ticket (404 while the backend's real-time switch is off, or on a backend without it). */
  getRealtimeTicket: () =>
    apiRequest<NotificationRealtimeTicket>(BASE, "/notifications/realtime/ticket", { method: "POST" }),

  getPreferences: () => apiRequest<NotificationPreferences>(BASE, "/notifications/preferences"),

  updatePreferences: (input: NotificationPreferencesUpdateInput) =>
    apiRequest<NotificationPreferences>(BASE, "/notifications/preferences", { method: "PATCH", body: input }),
};
