"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { notification } from "@/api/notification";
import { qk } from "@/lib/queryKeys";
import type { NotificationPage } from "@/types/notification";

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => notification.markAllRead(),
    onSuccess: () => {
      // Show them read at once in every cached page; the refetch below brings the backend's own state.
      qc.setQueriesData<NotificationPage>({ queryKey: qk.notificationLists }, (page) =>
        page ? { ...page, items: page.items.map((n) => (n.is_read ? n : { ...n, is_read: true })) } : page,
      );
    },
    // Also after an error: the change may have been stored and only the answer lost.
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.notificationUnreadCount });
      void qc.invalidateQueries({ queryKey: qk.notificationLists });
    },
  });
}
