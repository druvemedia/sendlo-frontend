"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { notification } from "@/api/notification";
import { qk } from "@/lib/queryKeys";
import type { NotificationPage } from "@/types/notification";

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notification.markRead(id),
    onSuccess: (updated, id) => {
      // Show it read at once in every cached page, then refetch (an unread-only page drops it, totals change).
      qc.setQueriesData<NotificationPage>({ queryKey: qk.notificationLists }, (page) =>
        page
          ? { ...page, items: page.items.map((n) => (n.id === id ? { ...n, is_read: true, read_at: updated?.read_at ?? n.read_at } : n)) }
          : page,
      );
    },
    // Also after an error: the read may have been stored and only the answer lost, so ask the backend.
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.notificationUnreadCount });
      void qc.invalidateQueries({ queryKey: qk.notificationLists });
    },
  });
}
